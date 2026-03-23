export type AnalysisPayload = {
  resumeScore: number;
  atsScore: number;
  strengths: string[];
  weaknesses: string[];
  missingSkills: string[];
  suggestions: string[];
  bestRoles: string[];
  interviewQuestions: string[];
  raw: Record<string, unknown>;
};

export type AtsScorePayload = {
  atsScore: number;
  missingSkills: string[];
  improvementSuggestions: string[];
  raw: Record<string, unknown>;
};

export type JobMatchPayload = AtsScorePayload;
