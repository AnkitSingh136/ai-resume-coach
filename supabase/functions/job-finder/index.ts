import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type NormalizedJob = {
  id: string;
  source: string;
  external_job_id: string;
  job_title: string;
  company_name: string;
  company_logo: string | null;
  location: string;
  salary: string;
  experience: string;
  is_remote: boolean;
  job_description: string;
  job_link: string;
  required_skills: string[];
  match_percentage: number;
  match_reason: string;
};

const normalizeText = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const cleanHtml = (input: string) => input.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

const firstNonEmpty = (...values: (string | null | undefined)[]) => values.find((value) => value && value.trim()) ?? "";

const parseSalaryToNumber = (salary: string) => {
  const raw = salary.replace(/,/g, "");
  const numbers = raw.match(/\d{2,7}/g);
  if (!numbers?.length) return null;
  return Math.max(...numbers.map((value) => Number(value)).filter((value) => Number.isFinite(value)));
};

const inferExperience = (description: string, tags: string[]) => {
  const combined = `${description} ${tags.join(" ")}`.toLowerCase();
  const direct = combined.match(/(\d\+?)\s*(year|years|yr|yrs)/);
  if (direct) return `${direct[1]} years`;
  if (combined.includes("senior")) return "5+ years";
  if (combined.includes("mid")) return "2-4 years";
  if (combined.includes("junior") || combined.includes("entry")) return "0-2 years";
  return "Any";
};

const normalizeExperienceLabel = (value: string) => value.toLowerCase().replace(/years?|yrs?|yr/g, "").trim();

const experienceMatches = (jobExperience: string, filterExperience: string) => {
  if (!filterExperience) return true;
  const job = normalizeExperienceLabel(jobExperience);
  const filter = normalizeExperienceLabel(filterExperience);

  if (!job || job === "any") return true;
  if (job.includes(filter) || filter.includes(job)) return true;

  const filterNums = filter.match(/\d+/g)?.map(Number) ?? [];
  const jobNums = job.match(/\d+/g)?.map(Number) ?? [];

  if (!filterNums.length || !jobNums.length) return true;

  const filterMin = filterNums[0];
  const filterMax = filter.includes("+") ? 99 : (filterNums[1] ?? filterNums[0]);
  const jobMin = jobNums[0];
  const jobMax = job.includes("+") ? 99 : (jobNums[1] ?? jobNums[0]);

  return jobMax >= filterMin && filterMax >= jobMin;
};

const overlaps = (skills: string[], text: string) => {
  const lower = text.toLowerCase();
  return skills.filter((skill) => lower.includes(skill.toLowerCase()));
};

const buildMatch = (skills: string[], role: string, job: Omit<NormalizedJob, "match_percentage" | "match_reason">) => {
  const searchable = `${job.job_title} ${job.job_description} ${job.required_skills.join(" ")}`;
  const matchedSkills = overlaps(skills, searchable);
  const skillScore = skills.length > 0 ? Math.round((matchedSkills.length / skills.length) * 70) : 35;
  const roleScore = role && searchable.toLowerCase().includes(role.toLowerCase()) ? 20 : 8;
  const remoteBoost = job.is_remote ? 5 : 0;
  const matchPercentage = Math.max(18, Math.min(98, skillScore + roleScore + remoteBoost));
  const reason = matchedSkills.length
    ? `Strong overlap in ${matchedSkills.slice(0, 4).join(", ")}${matchedSkills.length > 4 ? " and more" : ""}.`
    : "Partial overlap found; this role can still be targeted with resume keyword improvements.";

  return {
    match_percentage: matchPercentage,
    match_reason: reason,
  };
};

const extractSkills = async (apiKey: string, resumeText: string) => {
  const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-3-flash-preview",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "Return strict JSON: { skills: string[] }. Extract practical technical and role skills from the resume. Keep max 20 concise skills.",
        },
        {
          role: "user",
          content: `Extract skills from this resume:\n\n${resumeText.slice(0, 12000)}`,
        },
      ],
    }),
  });

  if (!aiRes.ok) {
    const errorBody = await aiRes.text();
    throw new Error(`Skill extraction failed [${aiRes.status}]: ${errorBody}`);
  }

  const payload = await aiRes.json();
  const content = payload?.choices?.[0]?.message?.content;
  const parsed = typeof content === "string" ? JSON.parse(content) : {};
  const skills = Array.isArray(parsed?.skills)
    ? parsed.skills
        .filter((value: unknown) => typeof value === "string")
        .map((value: string) => value.trim())
        .filter(Boolean)
        .slice(0, 20)
    : [];

  return skills;
};

const deriveSkillsFromRole = (role: string) =>
  role
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 2)
    .slice(0, 8);

const fetchRemotiveJobs = async (search: string) => {
  const url = `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(search)}`;
  const response = await fetch(url);
  if (!response.ok) return [];
  const data = await response.json();
  return Array.isArray(data?.jobs) ? data.jobs : [];
};

const fetchArbeitnowJobs = async (search: string) => {
  const url = `https://www.arbeitnow.com/api/job-board-api?search=${encodeURIComponent(search)}`;
  const response = await fetch(url);
  if (!response.ok) return [];
  const data = await response.json();
  return Array.isArray(data?.data) ? data.data : [];
};

const normalizeJobs = (
  remotiveJobs: any[],
  arbeitnowJobs: any[],
  skills: string[],
  targetRole: string,
) => {
  const normalizedRemotive = remotiveJobs.map((job) => {
    const description = cleanHtml(normalizeText(job.description));
    const tags = Array.isArray(job.tags) ? job.tags.filter((tag: unknown) => typeof tag === "string") : [];

    const baseJob = {
      id: `remotive-${normalizeText(job.id)}`,
      source: "Remotive",
      external_job_id: `remotive-${normalizeText(job.id)}`,
      job_title: firstNonEmpty(normalizeText(job.title), targetRole),
      company_name: firstNonEmpty(normalizeText(job.company_name), "Unknown Company"),
      company_logo: normalizeText(job.company_logo_url) || null,
      location: firstNonEmpty(normalizeText(job.candidate_required_location), "Remote"),
      salary: normalizeText(job.salary),
      experience: inferExperience(description, tags as string[]),
      is_remote: true,
      job_description: description,
      job_link: firstNonEmpty(normalizeText(job.url), "#"),
      required_skills: (tags as string[]).slice(0, 12),
    };

    return {
      ...baseJob,
      ...buildMatch(skills, targetRole, baseJob),
    };
  });

  const normalizedArbeitnow = arbeitnowJobs.map((job) => {
    const description = cleanHtml(normalizeText(job.description));
    const tags = Array.isArray(job.tags) ? job.tags.filter((tag: unknown) => typeof tag === "string") : [];
    const location = firstNonEmpty(normalizeText(job.location), normalizeText(job.job_types?.[0]), "Not specified");

    const baseJob = {
      id: `arbeitnow-${normalizeText(job.slug)}`,
      source: "Arbeitnow",
      external_job_id: `arbeitnow-${normalizeText(job.slug)}`,
      job_title: firstNonEmpty(normalizeText(job.title), targetRole),
      company_name: firstNonEmpty(normalizeText(job.company_name), "Unknown Company"),
      company_logo: normalizeText(job.company_logo) || null,
      location,
      salary: normalizeText(job.salary),
      experience: inferExperience(description, tags as string[]),
      is_remote: Boolean(job.remote) || location.toLowerCase().includes("remote"),
      job_description: description,
      job_link: firstNonEmpty(normalizeText(job.url), "#"),
      required_skills: (tags as string[]).slice(0, 12),
    };

    return {
      ...baseJob,
      ...buildMatch(skills, targetRole, baseJob),
    };
  });

  return [...normalizedRemotive, ...normalizedArbeitnow]
    .filter((job) => job.job_link && job.job_link !== "#")
    .sort((a, b) => b.match_percentage - a.match_percentage);
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ success: false, error: "Missing authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    if (!supabaseUrl) throw new Error("SUPABASE_URL is not configured");

    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseAnonKey) throw new Error("SUPABASE_ANON_KEY is not configured");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const db = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const action = normalizeText(body?.action);
    const payload = typeof body?.payload === "object" && body?.payload ? body.payload : {};

    if (action === "save_job") {
      const jobCacheId = normalizeText(payload.jobCacheId);
      if (!jobCacheId) throw new Error("jobCacheId is required");

      const { error } = await db
        .from("saved_jobs")
        .upsert({ user_id: user.id, job_cache_id: jobCacheId }, { onConflict: "user_id,job_cache_id", ignoreDuplicates: true });
      if (error) throw error;

      return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "unsave_job") {
      const jobCacheId = normalizeText(payload.jobCacheId);
      if (!jobCacheId) throw new Error("jobCacheId is required");

      const { error } = await db.from("saved_jobs").delete().eq("user_id", user.id).eq("job_cache_id", jobCacheId);
      if (error) throw error;

      return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "list_saved_jobs") {
      const { data, error } = await db
        .from("saved_jobs")
        .select("id, created_at, job_cache:jobs_cache(*)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      const savedJobs = (data ?? [])
        .map((item: any) => item.job_cache)
        .filter(Boolean)
        .map((job: any) => ({
          id: job.id,
          jobCacheId: job.id,
          source: job.source,
          jobTitle: job.job_title,
          companyName: job.company_name,
          companyLogo: job.company_logo,
          location: job.location ?? "",
          salary: job.salary ?? "",
          experience: job.experience ?? "Any",
          isRemote: Boolean(job.is_remote),
          jobDescription: job.job_description ?? "",
          jobLink: job.job_link,
          requiredSkills: Array.isArray(job.required_skills) ? job.required_skills : [],
          matchPercentage: Number(job.match_percentage ?? 0),
          matchReason: job.match_reason ?? "",
          isSaved: true,
        }));

      return new Response(JSON.stringify({ success: true, data: savedJobs }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action !== "search_jobs") {
      return new Response(JSON.stringify({ success: false, error: "Unknown action" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const resumeText = normalizeText(payload.resumeText);
    const targetRole = firstNonEmpty(normalizeText(payload.targetRole), "Software Engineer");
    const query = normalizeText(payload.query);
    const location = normalizeText(payload.location);
    const experience = normalizeText(payload.experience);
    const salaryMin = Number(payload.salaryMin ?? 0);
    const remoteOnly = Boolean(payload.remoteOnly);
    const page = Math.max(1, Number(payload.page ?? 1));
    const pageSize = Math.min(20, Math.max(3, Number(payload.pageSize ?? 9)));

    const searchTerm = firstNonEmpty(query, targetRole);

    const [remotiveJobs, arbeitnowJobs, extractedSkills] = await Promise.all([
      fetchRemotiveJobs(searchTerm),
      fetchArbeitnowJobs(searchTerm),
      resumeText ? extractSkills(LOVABLE_API_KEY, resumeText) : Promise.resolve<string[]>([]),
    ]);

    const skills = extractedSkills.length > 0 ? extractedSkills : deriveSkillsFromRole(targetRole);

    let jobs = normalizeJobs(remotiveJobs, arbeitnowJobs, skills, targetRole);

    jobs = jobs.filter((job) => {
      if (targetRole) {
        const combined = `${job.job_title} ${job.job_description} ${job.required_skills.join(" ")}`.toLowerCase();
        const roleTokens = targetRole
          .toLowerCase()
          .split(/\s+/)
          .map((token) => token.trim())
          .filter((token) => token.length > 2);

        const matchedRoleTokens = roleTokens.filter((token) => combined.includes(token));
        if (roleTokens.length > 0 && matchedRoleTokens.length === 0) return false;
      }

      if (query && !`${job.job_title} ${job.company_name} ${job.job_description}`.toLowerCase().includes(query.toLowerCase())) return false;
      if (location && !job.location.toLowerCase().includes(location.toLowerCase())) return false;
      if (remoteOnly && !job.is_remote) return false;
      if (experience && !experienceMatches(job.experience, experience)) return false;
      if (salaryMin > 0) {
        const parsed = parseSalaryToNumber(job.salary);
        if (parsed && parsed < salaryMin) return false;
      }
      return true;
    });

    const total = jobs.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const boundedPage = Math.min(page, totalPages);
    const start = (boundedPage - 1) * pageSize;
    const pagedJobs = jobs.slice(start, start + pageSize);

    if (pagedJobs.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            jobs: [],
            page: boundedPage,
            pageSize,
            total,
            totalPages,
            extractedSkills: skills,
          },
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const rowsToCache = pagedJobs.map((job) => ({
      user_id: user.id,
      source: job.source,
      external_job_id: job.external_job_id,
      job_title: job.job_title,
      company_name: job.company_name,
      company_logo: job.company_logo,
      location: job.location,
      salary: job.salary,
      experience: job.experience,
      is_remote: job.is_remote,
      job_description: job.job_description,
      job_link: job.job_link,
      required_skills: job.required_skills,
      match_percentage: job.match_percentage,
      match_reason: job.match_reason,
      fetched_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    }));

    const { data: cachedRows, error: cacheError } = await db
      .from("jobs_cache")
      .upsert(rowsToCache, { onConflict: "user_id,source,external_job_id" })
      .select("id, source, external_job_id");

    if (cacheError) throw cacheError;

    const cacheMap = new Map<string, string>();
    for (const row of cachedRows ?? []) {
      const key = `${row.source}:${row.external_job_id}`;
      cacheMap.set(key, row.id);
    }

    const cacheIds = Array.from(cacheMap.values());
    const { data: savedRows, error: savedError } = await db
      .from("saved_jobs")
      .select("job_cache_id")
      .eq("user_id", user.id)
      .in("job_cache_id", cacheIds);

    if (savedError) throw savedError;

    const savedIds = new Set((savedRows ?? []).map((row: any) => row.job_cache_id));

    const responseJobs = pagedJobs.map((job) => {
      const cacheKey = `${job.source}:${job.external_job_id}`;
      const jobCacheId = cacheMap.get(cacheKey) ?? "";

      return {
        id: job.id,
        jobCacheId,
        source: job.source,
        jobTitle: job.job_title,
        companyName: job.company_name,
        companyLogo: job.company_logo,
        location: job.location,
        salary: job.salary,
        experience: job.experience,
        isRemote: job.is_remote,
        jobDescription: job.job_description,
        jobLink: job.job_link,
        requiredSkills: job.required_skills,
        matchPercentage: job.match_percentage,
        matchReason: job.match_reason,
        isSaved: savedIds.has(jobCacheId),
      };
    });

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          jobs: responseJobs,
          page: boundedPage,
          pageSize,
          total,
          totalPages,
          extractedSkills: skills,
        },
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ success: false, error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
