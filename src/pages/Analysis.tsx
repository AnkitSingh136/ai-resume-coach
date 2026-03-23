import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { downloadAnalysisReport } from "@/lib/report";
import type { AnalysisPayload } from "@/types/app";

const AnalysisPage = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [analysis, setAnalysis] = useState<AnalysisPayload | null>(null);

  useEffect(() => {
    if (!user) return;
    const analysisId = searchParams.get("id");

    const load = async () => {
      let query = supabase
        .from("resume_analyses")
        .select("resume_score, ats_score, strengths, weaknesses, missing_skills, improvement_suggestions, best_suited_roles, interview_questions, full_analysis")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1);

      if (analysisId) query = query.eq("id", analysisId);

      const { data } = await query.maybeSingle();
      if (!data) return;

      setAnalysis({
        resumeScore: data.resume_score ?? 0,
        atsScore: data.ats_score ?? 0,
        strengths: (data.strengths as string[]) ?? [],
        weaknesses: (data.weaknesses as string[]) ?? [],
        missingSkills: (data.missing_skills as string[]) ?? [],
        suggestions: (data.improvement_suggestions as string[]) ?? [],
        bestRoles: (data.best_suited_roles as string[]) ?? [],
        interviewQuestions: (data.interview_questions as string[]) ?? [],
        raw: (data.full_analysis as Record<string, unknown>) ?? {},
      });
    };

    void load();
  }, [searchParams, user]);

  if (!analysis) {
    return <div className="app-card p-4 animate-fade-in">No analysis yet. Upload your resume first.</div>;
  }

  const metricCards = [
    { label: "Resume Score", value: analysis.resumeScore },
    { label: "ATS Score", value: analysis.atsScore },
  ];

  return (
    <div className="d-grid gap-3 animate-fade-in">
      <div className="row g-3">
        {metricCards.map((metric) => (
          <div className="col-12 col-md-6" key={metric.label}>
            <div className="app-card p-3">
              <p className="text-muted mb-1">{metric.label}</p>
              <h1 className="display-6 mb-2">{metric.value}/100</h1>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${Math.max(0, Math.min(100, metric.value))}%` }} />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="row g-3">
        {[
          { title: "Strengths", items: analysis.strengths },
          { title: "Weaknesses", items: analysis.weaknesses },
          { title: "Missing Skills", items: analysis.missingSkills },
          { title: "Improvement Suggestions", items: analysis.suggestions },
          { title: "Best Suited Roles", items: analysis.bestRoles },
          { title: "Interview Questions", items: analysis.interviewQuestions },
        ].map((section) => (
          <div className="col-12 col-lg-6" key={section.title}>
            <div className="app-card p-3 h-100">
              <h2 className="h5 mb-2">{section.title}</h2>
              <ul className="mb-0 d-grid gap-1">
                {section.items.length > 0 ? section.items.map((item, idx) => <li key={`${section.title}-${idx}`}>{item}</li>) : <li>No data</li>}
              </ul>
            </div>
          </div>
        ))}
      </div>

      <div>
        <Button variant="hero" onClick={() => downloadAnalysisReport(analysis)}>
          Download Resume Report PDF
        </Button>
      </div>
    </div>
  );
};

export default AnalysisPage;
