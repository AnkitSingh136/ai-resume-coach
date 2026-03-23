import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const selectedResume = useMemo(
    () => resumes.find((item) => item.id === selectedResumeId),
    [resumes, selectedResumeId],
  );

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

  useEffect(() => {
    if (!viewportRef.current) return;
    viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    setMessages([]);
    setSessionId(null);
  }, [selectedResumeId]);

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

    if (!selectedResume?.extracted_text) {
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

      const reply = await chatWithInterviewBot(selectedResume.extracted_text, nextMessages);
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

  const setQuickPrompt = (value: string) => {
    setPrompt(value);
  };

  return (
    <div className="space-y-4">
      <Card className="border-border/70 bg-card/95 backdrop-blur">
        <CardHeader className="space-y-1 pb-4">
          <CardTitle className="text-xl">AI HR Interview Coach</CardTitle>
          <p className="text-sm text-muted-foreground">
            Practice realistic interview rounds, get feedback, and request ideal answers anytime.
          </p>
        </CardHeader>
        <CardContent className="pt-0">
          <label htmlFor="resume-select" className="mb-2 block text-sm font-medium text-foreground">
            Select Resume
          </label>
          <select
            id="resume-select"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
        </CardContent>
      </Card>

      <Card className="border-border/70 bg-card/95 backdrop-blur">
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" type="button" onClick={() => setQuickPrompt("Ask me the first interview question.")}> 
              First question
            </Button>
            <Button
              variant="soft"
              size="sm"
              type="button"
              onClick={() => setQuickPrompt("Please give me an ideal answer to your last question.")}
            >
              Show ideal answer
            </Button>
            <Button
              variant="soft"
              size="sm"
              type="button"
              onClick={() => setQuickPrompt("Rate my last answer and tell me how to improve it.")}
            >
              Rate my answer
            </Button>
          </div>

          <div className="rounded-xl border border-border bg-background/60">
            <ScrollArea className="h-[54vh]" viewportRef={viewportRef}>
              <div className="space-y-3 p-4">
                {messages.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Start with “Ask me the first interview question.”</p>
                ) : (
                  messages.map((message, idx) => (
                    <div
                      key={`msg-${idx}`}
                      className={`flex gap-3 ${message.role === "assistant" ? "justify-start" : "justify-end"}`}
                    >
                      {message.role === "assistant" && (
                        <Avatar className="h-8 w-8 border border-border">
                          <AvatarFallback className="text-xs font-semibold">HR</AvatarFallback>
                        </Avatar>
                      )}

                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                          message.role === "assistant"
                            ? "border border-border bg-card text-card-foreground"
                            : "hero-gradient text-primary-foreground"
                        }`}
                      >
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wide opacity-80">
                          {message.role === "assistant" ? "HR Coach" : "You"}
                        </p>
                        <p className="whitespace-pre-wrap break-words">{message.content}</p>
                      </div>

                      {message.role === "user" && (
                        <Avatar className="h-8 w-8 border border-border">
                          <AvatarFallback className="text-xs font-semibold">YU</AvatarFallback>
                        </Avatar>
                      )}
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
          </div>

          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={onSend}>
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Type your answer, or ask: 'Give me an ideal answer to this question'"
              disabled={loading || !selectedResumeId}
            />
            <Button type="submit" variant="hero" disabled={loading || !prompt.trim() || !selectedResumeId}>
              {loading ? "Sending..." : "Send"}
            </Button>
          </form>

          {!selectedResumeId && <p className="text-xs text-muted-foreground">Select a resume to start interview practice.</p>}
        </CardContent>
      </Card>
    </div>
  );
};

export default InterviewBotPage;
