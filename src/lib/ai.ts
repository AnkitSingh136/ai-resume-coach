import { supabase } from "@/integrations/supabase/client";
import type { AnalysisPayload, AtsScorePayload } from "@/types/app";

export const analyzeResumeWithAI = async (resumeText: string): Promise<AnalysisPayload> => {
  const { data, error } = await supabase.functions.invoke("resume-analysis", {
    body: { resumeText },
  });

  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.error || "Analysis failed");

  return {
    resumeScore: data.result.resumeScore ?? 0,
    atsScore: data.result.atsScore ?? 0,
    strengths: data.result.strengths ?? [],
    weaknesses: data.result.weaknesses ?? [],
    missingSkills: data.result.missingSkills ?? [],
    suggestions: data.result.suggestions ?? [],
    bestRoles: data.result.bestRoles ?? [],
    interviewQuestions: data.result.interviewQuestions ?? [],
    raw: data.result,
  };
};

export const analyzeAtsScoreWithAI = async (resumeText: string, jobDescription: string): Promise<AtsScorePayload> => {
  const { data, error } = await supabase.functions.invoke("job-match", {
    body: { resumeText, jobDescription },
  });

  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.error || "ATS analysis failed");

  return {
    atsScore: data.result.matchPercentage ?? 0,
    missingSkills: data.result.missingSkills ?? [],
    improvementSuggestions: data.result.improvementSuggestions ?? [],
    raw: data.result,
  };
};

export const matchJobWithAI = analyzeAtsScoreWithAI;

export const chatWithInterviewBot = async (resumeText: string, messages: { role: string; content: string }[]) => {
  const { data, error } = await supabase.functions.invoke("interview-chat", {
    body: { resumeText, messages },
  });

  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.error || "Interview bot error");

  return data.reply as string;
};

export const runInterviewBot = async (
  resumeText: string,
  messages: { role: string; content: string }[],
  options?: { jobRole?: string; mode?: "chat" | "report" },
) => {
  const { data, error } = await supabase.functions.invoke("interview-chat", {
    body: {
      resumeText,
      messages,
      jobRole: options?.jobRole ?? "",
      mode: options?.mode ?? "chat",
    },
  });

  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.error || "Interview bot error");

  return data.reply as string;
};
