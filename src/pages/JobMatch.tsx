import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { analyzeAtsScoreWithAI } from "@/lib/ai";
import type { AtsScorePayload } from "@/types/app";

const JobMatchPage = () => {
  const { user } = useAuth();
  const [jobDescription, setJobDescription] = useState("");
  const [resumes, setResumes] = useState<{ id: string; file_name: string; extracted_text: string | null }[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [result, setResult] = useState<AtsScorePayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;

    supabase
      .from("resumes")
      .select("id, file_name, extracted_text")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setResumes(data ?? []);
        if (data?.[0]) setSelectedResumeId(data[0].id);
      });
  }, [user]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedResumeId || !user) return;

    const resume = resumes.find((item) => item.id === selectedResumeId);
    if (!resume?.extracted_text) {
      toast.error("This resume has no extracted text. Please re-upload it.");
      return;
    }

    setLoading(true);
    try {
      const atsResult = await analyzeAtsScoreWithAI(resume.extracted_text, jobDescription);
      setResult(atsResult);

      await supabase.from("job_matches").insert([
        {
          user_id: user.id,
          resume_id: selectedResumeId,
          job_description: jobDescription,
           match_percentage: atsResult.atsScore,
           missing_skills: atsResult.missingSkills,
           improvement_suggestions: atsResult.improvementSuggestions,
           full_match: atsResult.raw as any,
        },
      ] as any);

      await supabase
        .from("recent_activities")
        .insert({ user_id: user.id, activity_type: "ats-score", description: "Ran ATS score analysis for a target role" });

      toast.success("ATS score analysis complete.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ATS score analysis failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-card p-4 animate-enter">
      <p className="text-muted text-uppercase small mb-2">ATS Optimizer</p>
      <h1 className="h4 fw-bold mb-3">Resume ATS Score vs Job Description</h1>
      <form className="d-grid gap-3" onSubmit={onSubmit}>
        <select
          className="h-10 w-full rounded-md border border-input bg-background/70 px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={selectedResumeId}
          onChange={(e) => setSelectedResumeId(e.target.value)}
          required
        >
          <option value="">Select a resume</option>
          {resumes.map((resume) => (
            <option key={resume.id} value={resume.id}>
              {resume.file_name}
            </option>
          ))}
        </select>

        <textarea
          className="min-h-40 w-full rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          rows={8}
           placeholder="Paste the target job description here to evaluate ATS alignment..."
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          required
        />

        <Button type="submit" variant="hero" disabled={loading}>
          {loading ? "Analyzing..." : "Analyze ATS Score"}
        </Button>
      </form>

      {result && (
        <div className="mt-4 d-grid gap-3">
          <div className="app-card p-3">
            <p className="text-muted mb-1">Estimated ATS Score</p>
            <h2 className="display-6 mb-0">{result.atsScore}%</h2>
          </div>

          <div className="app-card p-3">
            <h2 className="h5 mb-2">Feedback Summary</h2>
            <p className="mb-0 text-muted-foreground text-sm">
              Your feedback is now shown in clear numbered points so you can improve your resume step-by-step.
            </p>
          </div>

          <div className="row g-3">
            <div className="col-12 col-lg-6">
              <div className="app-card p-3 h-100">
                <h2 className="h5">Missing Skills</h2>
                {result.missingSkills.length > 0 ? (
                  <ol className="mb-0 list-decimal list-inside space-y-2">
                    {result.missingSkills.map((skill, idx) => (
                      <li key={`ms-${idx}`} className="leading-relaxed">
                        {skill}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mb-0 text-muted-foreground text-sm">No major missing skills found for this role.</p>
                )}
              </div>
            </div>
            <div className="col-12 col-lg-6">
              <div className="app-card p-3 h-100">
                <h2 className="h5">How to Improve ATS Score</h2>
                {result.improvementSuggestions.length > 0 ? (
                  <ol className="mb-0 list-decimal list-inside space-y-2">
                    {result.improvementSuggestions.map((suggestion, idx) => (
                      <li key={`is-${idx}`} className="leading-relaxed">
                        {suggestion}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mb-0 text-muted-foreground text-sm">No improvement suggestions available.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default JobMatchPage;
