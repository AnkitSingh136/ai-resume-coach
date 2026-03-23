import { ChangeEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { extractPdfText } from "@/lib/pdf";
import { analyzeResumeWithAI } from "@/lib/ai";

const UploadPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    if (selected?.type !== "application/pdf") {
      toast.error("Please upload a PDF resume.");
      return;
    }
    setFile(selected ?? null);
  };

  const onUpload = async () => {
    if (!file || !user) return;

    setLoading(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const storagePath = `${user.id}/${Date.now()}-${safeName}`;

      const { error: storageError } = await supabase.storage.from("resumes").upload(storagePath, file, { upsert: false });
      if (storageError) throw storageError;

      const extractedText = await extractPdfText(file);

      const { data: resumeRow, error: resumeError } = await supabase
        .from("resumes")
        .insert({ user_id: user.id, file_name: file.name, file_path: storagePath, extracted_text: extractedText })
        .select("id")
        .single();

      if (resumeError) throw resumeError;

      const analysis = await analyzeResumeWithAI(extractedText);

      const { data: analysisRow, error: analysisError } = await supabase
        .from("resume_analyses")
        .insert([{
          user_id: user.id,
          resume_id: resumeRow.id,
          resume_score: analysis.resumeScore,
          ats_score: analysis.atsScore,
          strengths: analysis.strengths,
          weaknesses: analysis.weaknesses,
          missing_skills: analysis.missingSkills,
          improvement_suggestions: analysis.suggestions,
          best_suited_roles: analysis.bestRoles,
          interview_questions: analysis.interviewQuestions,
          full_analysis: analysis.raw as any,
        }])
        .select("id")
        .single();

      if (analysisError) throw analysisError;

      await supabase.from("recent_activities").insert([
        { user_id: user.id, activity_type: "upload", description: "Uploaded a new resume" },
        { user_id: user.id, activity_type: "analysis", description: "Generated AI resume analysis" },
      ]);

      toast.success("Resume uploaded and analyzed successfully.");
      navigate(`/analysis?id=${analysisRow.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-card p-4 animate-enter">
      <p className="text-muted text-uppercase small mb-2">Resume intake</p>
      <h1 className="h4 fw-bold mb-3">Upload Resume (PDF)</h1>
      <p className="text-muted">Upload your latest resume and get AI-powered ATS + interview feedback instantly.</p>
      <div className="d-grid gap-3 mt-3">
        <input
          className="h-10 w-full rounded-md border border-input bg-background/70 px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          type="file"
          accept=".pdf,application/pdf"
          onChange={onFileChange}
        />
        <Button variant="hero" disabled={!file || loading} onClick={onUpload}>
          {loading ? "Processing resume..." : "Upload & Analyze"}
        </Button>
      </div>
    </div>
  );
};

export default UploadPage;
