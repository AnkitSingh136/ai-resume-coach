import { supabase } from "@/integrations/supabase/client";
import type { AnalysisPayload, AtsScorePayload } from "@/types/app";

type ResumeItem = { id: string; file_name: string; extracted_text: string | null };
type ActivityItem = { id: string; description: string; created_at: string };

const getCurrentUserId = async () => {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) throw new Error("Unauthorized");
  return user.id;
};

const mapAnalysisRow = (raw: Record<string, unknown>): AnalysisPayload => ({
  resumeScore: Number(raw.resume_score ?? 0),
  atsScore: Number(raw.ats_score ?? 0),
  strengths: (raw.strengths as string[]) ?? [],
  weaknesses: (raw.weaknesses as string[]) ?? [],
  missingSkills: (raw.missing_skills as string[]) ?? [],
  suggestions: (raw.improvement_suggestions as string[]) ?? [],
  bestRoles: (raw.best_suited_roles as string[]) ?? [],
  interviewQuestions: (raw.interview_questions as string[]) ?? [],
  raw: (raw.full_analysis as Record<string, unknown>) ?? {},
});

const callPostgresFallback = async <T>(action: string, payload?: Record<string, unknown>): Promise<T> => {
  const userId = await getCurrentUserId();

  if (action === "get_profile") {
    const { data, error } = await supabase
      .from("profiles")
      .select("full_name, headline, target_role, bio")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) throw error;
    return (data ?? null) as T;
  }

  if (action === "upsert_profile") {
    const { error } = await supabase.from("profiles").upsert(
      {
        user_id: userId,
        full_name: typeof payload?.full_name === "string" ? payload.full_name : "",
        headline: typeof payload?.headline === "string" ? payload.headline : "",
        target_role: typeof payload?.target_role === "string" ? payload.target_role : "",
        bio: typeof payload?.bio === "string" ? payload.bio : "",
      },
      { onConflict: "user_id" },
    );

    if (error) throw error;
    return { ok: true } as T;
  }

  if (action === "list_resumes") {
    const { data, error } = await supabase
      .from("resumes")
      .select("id, file_name, extracted_text")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return (data ?? []) as T;
  }

  if (action === "create_resume") {
    const { data, error } = await supabase
      .from("resumes")
      .insert({
        user_id: userId,
        file_name: String(payload?.file_name ?? ""),
        file_path: String(payload?.file_path ?? ""),
        extracted_text: String(payload?.extracted_text ?? ""),
      })
      .select("id")
      .single();

    if (error) throw error;
    return data as T;
  }

  if (action === "create_resume_analysis") {
    const { data, error } = await supabase
      .from("resume_analyses")
      .insert({
        user_id: userId,
        resume_id: String(payload?.resume_id ?? ""),
        resume_score: Number(payload?.resume_score ?? 0),
        ats_score: Number(payload?.ats_score ?? 0),
        strengths: Array.isArray(payload?.strengths) ? payload.strengths : [],
        weaknesses: Array.isArray(payload?.weaknesses) ? payload.weaknesses : [],
        missing_skills: Array.isArray(payload?.missing_skills) ? payload.missing_skills : [],
        improvement_suggestions: Array.isArray(payload?.improvement_suggestions) ? payload.improvement_suggestions : [],
        best_suited_roles: Array.isArray(payload?.best_suited_roles) ? payload.best_suited_roles : [],
        interview_questions: Array.isArray(payload?.interview_questions) ? payload.interview_questions : [],
        full_analysis: typeof payload?.full_analysis === "object" && payload.full_analysis ? payload.full_analysis : {},
      } as any)
      .select("id")
      .single();

    if (error) throw error;
    return data as T;
  }

  if (action === "get_latest_analysis") {
    let query = supabase
      .from("resume_analyses")
      .select(
        "resume_score, ats_score, strengths, weaknesses, missing_skills, improvement_suggestions, best_suited_roles, interview_questions, full_analysis, created_at",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1);

    if (typeof payload?.analysis_id === "string" && payload.analysis_id) {
      query = query.eq("id", payload.analysis_id);
    }

    const { data, error } = await query;
    if (error) throw error;

    const row = data?.[0] as Record<string, unknown> | undefined;
    return (row ? mapAnalysisRow(row) : null) as T;
  }

  if (action === "list_recent_activities") {
    const limit = Math.max(1, Math.min(20, Number(payload?.limit ?? 5)));
    const { data, error } = await supabase
      .from("recent_activities")
      .select("id, description, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data ?? []) as T;
  }

  if (action === "create_recent_activities") {
    const activities = Array.isArray(payload?.activities) ? payload.activities : [];
    if (!activities.length) return { ok: true } as T;

    const { error } = await supabase.from("recent_activities").insert(
      activities.map((item) => ({
        user_id: userId,
        activity_type: String(item.activity_type ?? "activity"),
        description: String(item.description ?? ""),
        metadata: typeof item.metadata === "object" && item.metadata ? item.metadata : {},
      })),
    );

    if (error) throw error;
    return { ok: true } as T;
  }

  if (action === "create_job_match") {
    const result = (payload?.result as Record<string, unknown>) ?? {};
    const { data, error } = await supabase
      .from("job_matches")
      .insert({
        user_id: userId,
        resume_id: String(payload?.resume_id ?? ""),
        job_description: String(payload?.job_description ?? ""),
        match_percentage: Number(result.atsScore ?? 0),
        missing_skills: Array.isArray(result.missingSkills) ? result.missingSkills : [],
        improvement_suggestions: Array.isArray(result.improvementSuggestions) ? result.improvementSuggestions : [],
        full_match: (result.raw as Record<string, unknown>) ?? {},
      } as any)
      .select("id")
      .single();

    if (error) throw error;
    return data as T;
  }

  if (action === "create_interview_session") {
    const { data, error } = await supabase
      .from("interview_sessions")
      .insert({
        user_id: userId,
        resume_id: (payload?.resume_id as string | null) ?? null,
        title:
          typeof payload?.title === "string" && payload.title.trim()
            ? payload.title.trim()
            : "Interview Practice Session",
      })
      .select("id")
      .single();

    if (error) throw error;
    return data as T;
  }

  if (action === "create_interview_message") {
    const { data, error } = await supabase
      .from("interview_messages")
      .insert({
        user_id: userId,
        session_id: String(payload?.session_id ?? ""),
        role: String(payload?.role ?? ""),
        content: String(payload?.content ?? ""),
      })
      .select("id")
      .single();

    if (error) throw error;
    return data as T;
  }

  throw new Error(`Action ${action} is not available in fallback mode`);
};

const callMongoData = async <T>(action: string, payload?: Record<string, unknown>): Promise<T> => {
  try {
    const { data, error } = await supabase.functions.invoke("mongo-data", {
      body: { action, payload: payload ?? {} },
    });

    if (error) throw new Error(error.message);
    if (!data?.success) throw new Error(data?.error || "Mongo operation failed");

    return data.data as T;
  } catch {
    return callPostgresFallback<T>(action, payload);
  }
};

export const getProfile = async () => {
  return callMongoData<{ full_name?: string | null; headline?: string | null; target_role?: string | null; bio?: string | null }>(
    "get_profile",
  );
};

export const upsertProfile = async (payload: { full_name: string; headline: string; target_role: string; bio: string }) => {
  return callMongoData<{ ok: true }>("upsert_profile", payload);
};

export const listResumes = async (): Promise<ResumeItem[]> => {
  return callMongoData<ResumeItem[]>("list_resumes");
};

export const createResume = async (payload: { file_name: string; file_path: string; extracted_text: string }) => {
  return callMongoData<{ id: string }>("create_resume", payload);
};

export const createResumeAnalysis = async (resumeId: string, analysis: AnalysisPayload) => {
  return callMongoData<{ id: string }>("create_resume_analysis", {
    resume_id: resumeId,
    resume_score: analysis.resumeScore,
    ats_score: analysis.atsScore,
    strengths: analysis.strengths,
    weaknesses: analysis.weaknesses,
    missing_skills: analysis.missingSkills,
    improvement_suggestions: analysis.suggestions,
    best_suited_roles: analysis.bestRoles,
    interview_questions: analysis.interviewQuestions,
    full_analysis: analysis.raw,
  });
};

export const getLatestAnalysis = async (analysisId?: string): Promise<AnalysisPayload | null> => {
  const raw = await callMongoData<Record<string, unknown> | AnalysisPayload | null>("get_latest_analysis", {
    analysis_id: analysisId ?? null,
  });

  if (!raw) return null;

  if ("resumeScore" in raw) {
    return raw as AnalysisPayload;
  }

  return mapAnalysisRow(raw);
};

export const listRecentActivities = async (limit = 5): Promise<ActivityItem[]> => {
  return callMongoData<ActivityItem[]>("list_recent_activities", { limit });
};

export const createRecentActivities = async (
  activities: { activity_type: string; description: string; metadata?: Record<string, unknown> }[],
) => {
  return callMongoData<{ ok: true }>("create_recent_activities", { activities });
};

export const createJobMatch = async (payload: {
  resume_id: string;
  job_description: string;
  result: AtsScorePayload;
}) => {
  return callMongoData<{ id: string }>("create_job_match", payload);
};

export const createInterviewSession = async (payload: { resume_id?: string | null; title: string }) => {
  return callMongoData<{ id: string }>("create_interview_session", payload);
};

export const createInterviewMessage = async (payload: { session_id: string; role: string; content: string }) => {
  return callMongoData<{ id: string }>("create_interview_message", payload);
};
