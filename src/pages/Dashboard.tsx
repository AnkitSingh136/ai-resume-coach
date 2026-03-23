import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bar } from "react-chartjs-2";
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend } from "chart.js";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { downloadAnalysisReport } from "@/lib/report";
import type { AnalysisPayload } from "@/types/app";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const DashboardPage = () => {
  const { user } = useAuth();
  const [latestAnalysis, setLatestAnalysis] = useState<AnalysisPayload | null>(null);
  const [activity, setActivity] = useState<{ id: string; description: string; created_at: string }[]>([]);

  useEffect(() => {
    if (!user) return;

    const load = async () => {
      const [analysisRes, activityRes] = await Promise.all([
        supabase
          .from("resume_analyses")
          .select("resume_score, ats_score, strengths, weaknesses, missing_skills, improvement_suggestions, best_suited_roles, interview_questions, full_analysis")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("recent_activities")
          .select("id, description, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(5),
      ]);

      if (analysisRes.data) {
        setLatestAnalysis({
          resumeScore: analysisRes.data.resume_score ?? 0,
          atsScore: analysisRes.data.ats_score ?? 0,
          strengths: (analysisRes.data.strengths as string[]) ?? [],
          weaknesses: (analysisRes.data.weaknesses as string[]) ?? [],
          missingSkills: (analysisRes.data.missing_skills as string[]) ?? [],
          suggestions: (analysisRes.data.improvement_suggestions as string[]) ?? [],
          bestRoles: (analysisRes.data.best_suited_roles as string[]) ?? [],
          interviewQuestions: (analysisRes.data.interview_questions as string[]) ?? [],
          raw: (analysisRes.data.full_analysis as Record<string, unknown>) ?? {},
        });
      }

      setActivity(activityRes.data ?? []);
    };

    void load();
  }, [user]);

  const chartData = useMemo(
    () => ({
      labels: ["Resume Score", "ATS Score"],
      datasets: [
        {
          label: "Performance",
          data: [latestAnalysis?.resumeScore ?? 0, latestAnalysis?.atsScore ?? 0],
          backgroundColor: ["hsl(var(--primary))", "hsl(var(--accent))"],
          borderRadius: 8,
        },
      ],
    }),
    [latestAnalysis],
  );

  return (
    <div className="row g-3 animate-fade-in">
      <div className="col-12 col-md-6 col-xl-3">
        <div className="app-card p-3">
          <p className="text-muted mb-1 text-uppercase small">Resume Score</p>
          <h2 className="display-6 mb-0 fw-bold">{latestAnalysis?.resumeScore ?? "--"}</h2>
        </div>
      </div>
      <div className="col-12 col-md-6 col-xl-3">
        <div className="app-card p-3">
          <p className="text-muted mb-1 text-uppercase small">ATS Score</p>
          <h2 className="display-6 mb-0 fw-bold">{latestAnalysis?.atsScore ?? "--"}</h2>
        </div>
      </div>
      <div className="col-12 col-xl-6">
        <div className="app-card p-3 d-flex gap-2 justify-content-end flex-wrap">
          <Button asChild variant="outline">
            <Link to="/interview-bot">Interview Questions</Link>
          </Button>
          <Button variant="hero" onClick={() => latestAnalysis && downloadAnalysisReport(latestAnalysis)}>
            Download Report
          </Button>
        </div>
      </div>

      <div className="col-12 col-xl-7">
        <div className="app-card p-3">
          <h3 className="h5 mb-3 fw-bold">Skills Chart</h3>
          <Bar data={chartData} options={{ responsive: true, plugins: { legend: { display: false } } }} />
        </div>
      </div>

      <div className="col-12 col-xl-5">
        <div className="app-card p-3">
          <h3 className="h5 mb-3 fw-bold">Recent Activity</h3>
          <div className="d-grid gap-2">
            {activity.length > 0 ? (
              activity.map((item) => (
                <div key={item.id} className="rounded-3 border border-border bg-background/60 p-2">
                  <p className="mb-1 fw-semibold">{item.description}</p>
                  <small className="text-muted">{new Date(item.created_at).toLocaleString()}</small>
                </div>
              ))
            ) : (
              <p className="text-muted mb-0">No activity yet. Upload a resume to get started.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
