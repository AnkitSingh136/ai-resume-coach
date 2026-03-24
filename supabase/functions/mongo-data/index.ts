import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { MongoClient } from "npm:mongodb@6.16.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

let cachedClient: MongoClient | null = null;

const normalizeMongoUri = async (mongoUri: string): Promise<string> => {
  if (!mongoUri.startsWith("mongodb+srv://")) return mongoUri;

  try {
    const parsed = new URL(mongoUri);
    const host = parsed.hostname;
    if (!host) return mongoUri;

    const srvRecords = await Deno.resolveDns(`_mongodb._tcp.${host}`, "SRV");
    if (!Array.isArray(srvRecords) || srvRecords.length === 0) return mongoUri;

    const hosts = srvRecords
      .map((record) => `${record.target.replace(/\.$/, "")}:${record.port}`)
      .join(",");

    const txtParams = new URLSearchParams();
    try {
      const txtRecords = await Deno.resolveDns(host, "TXT");
      for (const group of txtRecords) {
        const raw = group.join("");
        for (const entry of raw.split("&")) {
          const [key, value] = entry.split("=");
          if (key && value && !txtParams.has(key)) txtParams.set(key, value);
        }
      }
    } catch {
      // TXT records are optional for fallback normalization
    }

    const mergedParams = new URLSearchParams(parsed.search);
    txtParams.forEach((value, key) => {
      if (!mergedParams.has(key)) mergedParams.set(key, value);
    });
    if (!mergedParams.has("tls")) mergedParams.set("tls", "true");

    const auth = parsed.username
      ? `${encodeURIComponent(parsed.username)}:${encodeURIComponent(parsed.password)}@`
      : "";
    const dbPath = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "";
    const query = mergedParams.toString();

    return `mongodb://${auth}${hosts}${dbPath}${query ? `?${query}` : ""}`;
  } catch {
    return mongoUri;
  }
};

const buildMongoClient = (mongoUri: string) => {
  const tlsAllowInvalidCertificates = Deno.env.get("MONGODB_TLS_ALLOW_INVALID_CERTS") === "true";
  const tlsAllowInvalidHostnames = Deno.env.get("MONGODB_TLS_ALLOW_INVALID_HOSTNAMES") === "true";

  return new MongoClient(mongoUri, {
    connectTimeoutMS: 10000,
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 10,
    ...(tlsAllowInvalidCertificates ? { tlsAllowInvalidCertificates: true } : {}),
    ...(tlsAllowInvalidHostnames ? { tlsAllowInvalidHostnames: true } : {}),
  });
};

const getMongoDb = async () => {
  const mongoUri = Deno.env.get("MONGODB_URI");
  if (!mongoUri) throw new Error("MONGODB_URI is not configured");

  const resolvedMongoUri = await normalizeMongoUri(mongoUri);

  const dbNameFromEnv = Deno.env.get("MONGODB_DB_NAME")?.trim();
  const uriDbName = (() => {
    try {
      const parsed = new URL(resolvedMongoUri);
      return parsed.pathname.replace("/", "").trim() || null;
    } catch {
      return null;
    }
  })();

  const dbName = dbNameFromEnv || uriDbName || "ai_resume_analyser";

  if (cachedClient) {
    try {
      await cachedClient.db(dbName).command({ ping: 1 });
      return cachedClient.db(dbName);
    } catch {
      try {
        await cachedClient.close();
      } catch {
      }
      cachedClient = null;
    }
  }

  const nextClient = buildMongoClient(resolvedMongoUri);
  try {
    await nextClient.connect();
    await nextClient.db(dbName).command({ ping: 1 });
    cachedClient = nextClient;
  } catch (error) {
    try {
      await nextClient.close();
    } catch {
    }
    throw error;
  }

  return cachedClient.db(dbName);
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

    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const action = typeof body?.action === "string" ? body.action : "";
    const payload = typeof body?.payload === "object" && body.payload ? body.payload : {};
    const now = new Date().toISOString();

    const db = await getMongoDb();

    if (action === "get_profile") {
      const profile = await db.collection("profiles").findOne(
        { user_id: user.id },
        { projection: { _id: 0, full_name: 1, headline: 1, target_role: 1, bio: 1 } },
      );

      return new Response(JSON.stringify({ success: true, data: profile ?? null }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "upsert_profile") {
      await db.collection("profiles").updateOne(
        { user_id: user.id },
        {
          $set: {
            full_name: typeof payload.full_name === "string" ? payload.full_name : "",
            headline: typeof payload.headline === "string" ? payload.headline : "",
            target_role: typeof payload.target_role === "string" ? payload.target_role : "",
            bio: typeof payload.bio === "string" ? payload.bio : "",
            updated_at: now,
          },
          $setOnInsert: {
            id: crypto.randomUUID(),
            user_id: user.id,
            created_at: now,
          },
        },
        { upsert: true },
      );

      return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "list_resumes") {
      const resumes = await db
        .collection("resumes")
        .find(
          { user_id: user.id },
          { projection: { _id: 0, id: 1, file_name: 1, extracted_text: 1, created_at: 1 } },
        )
        .sort({ created_at: -1 })
        .toArray();

      return new Response(JSON.stringify({ success: true, data: resumes }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create_resume") {
      const id = crypto.randomUUID();
      const fileName = typeof payload.file_name === "string" ? payload.file_name : "";
      const filePath = typeof payload.file_path === "string" ? payload.file_path : "";
      const extractedText = typeof payload.extracted_text === "string" ? payload.extracted_text : "";

      if (!fileName || !filePath) throw new Error("file_name and file_path are required");

      await db.collection("resumes").insertOne({
        id,
        user_id: user.id,
        file_name: fileName,
        file_path: filePath,
        extracted_text: extractedText,
        uploaded_at: now,
        created_at: now,
        updated_at: now,
      });

      return new Response(JSON.stringify({ success: true, data: { id } }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create_resume_analysis") {
      const id = crypto.randomUUID();
      const resumeId = typeof payload.resume_id === "string" ? payload.resume_id : "";
      if (!resumeId) throw new Error("resume_id is required");

      const resume = await db.collection("resumes").findOne({ id: resumeId, user_id: user.id }, { projection: { id: 1 } });
      if (!resume) throw new Error("Resume not found");

      await db.collection("resume_analyses").insertOne({
        id,
        user_id: user.id,
        resume_id: resumeId,
        resume_score: Number(payload.resume_score ?? 0),
        ats_score: Number(payload.ats_score ?? 0),
        strengths: Array.isArray(payload.strengths) ? payload.strengths : [],
        weaknesses: Array.isArray(payload.weaknesses) ? payload.weaknesses : [],
        missing_skills: Array.isArray(payload.missing_skills) ? payload.missing_skills : [],
        improvement_suggestions: Array.isArray(payload.improvement_suggestions) ? payload.improvement_suggestions : [],
        best_suited_roles: Array.isArray(payload.best_suited_roles) ? payload.best_suited_roles : [],
        interview_questions: Array.isArray(payload.interview_questions) ? payload.interview_questions : [],
        full_analysis: typeof payload.full_analysis === "object" && payload.full_analysis ? payload.full_analysis : {},
        created_at: now,
        updated_at: now,
      });

      return new Response(JSON.stringify({ success: true, data: { id } }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_latest_analysis") {
      const analysisId = typeof payload.analysis_id === "string" ? payload.analysis_id : "";
      const query = analysisId ? { user_id: user.id, id: analysisId } : { user_id: user.id };

      const analysis = await db
        .collection("resume_analyses")
        .find(query, {
          projection: {
            _id: 0,
            resume_score: 1,
            ats_score: 1,
            strengths: 1,
            weaknesses: 1,
            missing_skills: 1,
            improvement_suggestions: 1,
            best_suited_roles: 1,
            interview_questions: 1,
            full_analysis: 1,
            created_at: 1,
          },
        })
        .sort({ created_at: -1 })
        .limit(1)
        .toArray();

      return new Response(JSON.stringify({ success: true, data: analysis[0] ?? null }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "list_recent_activities") {
      const limit = Math.max(1, Math.min(20, Number(payload.limit ?? 5)));
      const activities = await db
        .collection("recent_activities")
        .find(
          { user_id: user.id },
          {
            projection: {
              _id: 0,
              id: 1,
              description: 1,
              created_at: 1,
            },
          },
        )
        .sort({ created_at: -1 })
        .limit(limit)
        .toArray();

      return new Response(JSON.stringify({ success: true, data: activities }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create_recent_activities") {
      const activities = Array.isArray(payload.activities) ? payload.activities : [];
      if (!activities.length) throw new Error("activities are required");

      const docs = activities.map((item) => ({
        id: crypto.randomUUID(),
        user_id: user.id,
        activity_type: typeof item.activity_type === "string" ? item.activity_type : "activity",
        description: typeof item.description === "string" ? item.description : "",
        metadata: typeof item.metadata === "object" && item.metadata ? item.metadata : {},
        created_at: now,
      }));

      await db.collection("recent_activities").insertMany(docs);

      return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create_job_match") {
      const id = crypto.randomUUID();
      const resumeId = typeof payload.resume_id === "string" ? payload.resume_id : "";
      const jobDescription = typeof payload.job_description === "string" ? payload.job_description : "";
      const result = typeof payload.result === "object" && payload.result ? payload.result : {};

      if (!resumeId || !jobDescription) throw new Error("resume_id and job_description are required");

      const resume = await db.collection("resumes").findOne({ id: resumeId, user_id: user.id }, { projection: { id: 1 } });
      if (!resume) throw new Error("Resume not found");

      await db.collection("job_matches").insertOne({
        id,
        user_id: user.id,
        resume_id: resumeId,
        job_description: jobDescription,
        match_percentage: Number((result as { atsScore?: number }).atsScore ?? 0),
        missing_skills: Array.isArray((result as { missingSkills?: unknown[] }).missingSkills)
          ? (result as { missingSkills?: unknown[] }).missingSkills
          : [],
        improvement_suggestions: Array.isArray((result as { improvementSuggestions?: unknown[] }).improvementSuggestions)
          ? (result as { improvementSuggestions?: unknown[] }).improvementSuggestions
          : [],
        full_match: (result as { raw?: Record<string, unknown> }).raw ?? {},
        created_at: now,
        updated_at: now,
      });

      return new Response(JSON.stringify({ success: true, data: { id } }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create_interview_session") {
      const id = crypto.randomUUID();
      const resumeId = typeof payload.resume_id === "string" ? payload.resume_id : null;
      const title = typeof payload.title === "string" && payload.title.trim() ? payload.title.trim() : "Interview Practice Session";

      if (resumeId) {
        const resume = await db.collection("resumes").findOne({ id: resumeId, user_id: user.id }, { projection: { id: 1 } });
        if (!resume) throw new Error("Resume not found");
      }

      await db.collection("interview_sessions").insertOne({
        id,
        user_id: user.id,
        resume_id: resumeId,
        title,
        created_at: now,
        updated_at: now,
      });

      return new Response(JSON.stringify({ success: true, data: { id } }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create_interview_message") {
      const id = crypto.randomUUID();
      const sessionId = typeof payload.session_id === "string" ? payload.session_id : "";
      const role = typeof payload.role === "string" ? payload.role : "";
      const content = typeof payload.content === "string" ? payload.content : "";

      if (!sessionId || !role || !content) throw new Error("session_id, role and content are required");

      const session = await db.collection("interview_sessions").findOne({ id: sessionId, user_id: user.id }, { projection: { id: 1 } });
      if (!session) throw new Error("Interview session not found");

      await db.collection("interview_messages").insertOne({
        id,
        session_id: sessionId,
        user_id: user.id,
        role,
        content,
        created_at: now,
      });

      return new Response(JSON.stringify({ success: true, data: { id } }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: false, error: "Unknown action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("mongo-data error", error);
    const rawMessage = error instanceof Error ? error.message : "Unknown error";
    const normalizedMessage = /received fatal alert: InternalError/i.test(rawMessage)
      ? "MongoDB TLS handshake failed from backend runtime. Please use a standard mongodb:// connection string (not mongodb+srv) and ensure your MongoDB network access allows this backend."
      : rawMessage;

    return new Response(
      JSON.stringify({
        success: false,
        error: normalizedMessage,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
