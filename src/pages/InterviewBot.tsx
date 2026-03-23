import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { chatWithInterviewBot } from "@/lib/ai";

type ChatMessage = { role: "user" | "assistant"; content: string };

const InterviewBotPage = () => {
  const { user } = useAuth();
  const [resumes, setResumes] = useState<{ id: string; file_name: string; extracted_text: string | null }[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState("");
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

  const ensureSession = async () => {
    if (!user) return null;
    if (sessionId) return sessionId;

    const { data, error } = await supabase
      .from("interview_sessions")
      .insert({ user_id: user.id, resume_id: selectedResumeId || null, title: "AI HR Interview" })
      .select("id")
      .single();

    if (error) throw error;
    setSessionId(data.id);
    return data.id;
  };

  const onSend = async (event: FormEvent) => {
    event.preventDefault();
    if (!prompt.trim() || !user || !selectedResumeId) return;

    const resume = resumes.find((item) => item.id === selectedResumeId);
    if (!resume?.extracted_text) {
      toast.error("Please select a resume with extracted text.");
      return;
    }

    setLoading(true);
    try {
      const nextMessages = [...messages, { role: "user" as const, content: prompt.trim() }];
      setMessages(nextMessages);
      const currentPrompt = prompt.trim();
      setPrompt("");

      const sid = await ensureSession();
      if (!sid) throw new Error("Could not start interview session");

      await supabase.from("interview_messages").insert({
        session_id: sid,
        user_id: user.id,
        role: "user",
        content: currentPrompt,
      });

      const reply = await chatWithInterviewBot(resume.extracted_text, nextMessages);
      const withReply = [...nextMessages, { role: "assistant" as const, content: reply }];
      setMessages(withReply);

      await supabase.from("interview_messages").insert({
        session_id: sid,
        user_id: user.id,
        role: "assistant",
        content: reply,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Chat failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-card p-4">
      <h1 className="h4 fw-bold mb-3">AI HR Interview Chatbot</h1>
      <div className="mb-3">
        <select
          className="form-select"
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
      </div>

      <div className="app-card p-3 mb-3" style={{ maxHeight: "55vh", overflowY: "auto" }}>
        {messages.length === 0 ? (
          <p className="text-muted mb-0">Start by saying: “Ask me a first interview question.”</p>
        ) : (
          <div className="d-grid gap-2">
            {messages.map((message, idx) => (
              <div
                key={`msg-${idx}`}
                className={`p-2 rounded ${message.role === "assistant" ? "bg-secondary" : "border"}`}
              >
                <strong>{message.role === "assistant" ? "HR Bot" : "You"}:</strong> {message.content}
              </div>
            ))}
          </div>
        )}
      </div>

      <form className="d-flex gap-2" onSubmit={onSend}>
        <input
          className="form-control"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Type your answer or ask for a new question..."
        />
        <Button type="submit" variant="hero" disabled={loading}>
          {loading ? "Sending..." : "Send"}
        </Button>
      </form>
    </div>
  );
};

export default InterviewBotPage;
