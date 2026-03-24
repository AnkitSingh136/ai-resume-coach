import { supabase } from "@/integrations/supabase/client";

export type JobSearchFilters = {
  resumeText: string;
  targetRole: string;
  query?: string;
  location?: string;
  experience?: string;
  salaryMin?: number;
  remoteOnly?: boolean;
  page?: number;
  pageSize?: number;
};

export type JobListing = {
  id: string;
  jobCacheId: string;
  source: string;
  jobTitle: string;
  companyName: string;
  companyLogo: string | null;
  location: string;
  salary: string;
  experience: string;
  isRemote: boolean;
  jobDescription: string;
  jobLink: string;
  requiredSkills: string[];
  matchPercentage: number;
  matchReason: string;
  isSaved: boolean;
};

export type JobSearchResponse = {
  jobs: JobListing[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  extractedSkills: string[];
};

const callJobFinder = async <T>(action: string, payload?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.functions.invoke("job-finder", {
    body: { action, payload: payload ?? {} },
  });

  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.error || "Job Finder request failed");

  return data.data as T;
};

export const searchJobs = async (filters: JobSearchFilters): Promise<JobSearchResponse> => {
  return callJobFinder<JobSearchResponse>("search_jobs", filters as Record<string, unknown>);
};

export const saveJob = async (jobCacheId: string) => {
  return callJobFinder<{ ok: true }>("save_job", { jobCacheId });
};

export const unsaveJob = async (jobCacheId: string) => {
  return callJobFinder<{ ok: true }>("unsave_job", { jobCacheId });
};

export const listSavedJobs = async (): Promise<JobListing[]> => {
  return callJobFinder<JobListing[]>("list_saved_jobs");
};
