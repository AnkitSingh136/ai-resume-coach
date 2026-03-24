import { supabase } from "@/integrations/supabase/client";
import type { AnalysisPayload, AtsScorePayload } from "@/types/app";

type ResumeItem = { id: string; file_name: string; extracted_text: string | null };
type ActivityItem = { id: string; description: string; created_at: string };

const callMongoData = async <T>(action: string, payload?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.functions.invoke("mongo-data", {
    body: { action, payload: payload ?? {} },
  });

  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.error || "Mongo operation failed");

  return data.data as T;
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
  const raw = await callMongoData<Record<string, unknown> | null>("get_latest_analysis", {
    analysis_id: analysisId ?? null,
  });

  if (!raw) return null;

  return {
    resumeScore: Number(raw.resume_score ?? 0),
    atsScore: Number(raw.ats_score ?? 0),
    strengths: (raw.strengths as string[]) ?? [],
    weaknesses: (raw.weaknesses as string[]) ?? [],
    missingSkills: (raw.missing_skills as string[]) ?? [],
    suggestions: (raw.improvement_suggestions as string[]) ?? [],
    bestRoles: (raw.best_suited_roles as string[]) ?? [],
    interviewQuestions: (raw.interview_questions as string[]) ?? [],
    raw: (raw.full_analysis as Record<string, unknown>) ?? {},
  };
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
