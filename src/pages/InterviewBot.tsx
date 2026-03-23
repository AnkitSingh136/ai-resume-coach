import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Mic, MicOff, Volume2, VolumeX, FileText, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { runInterviewBot } from "@/lib/ai";
import { InterviewMessageBubble } from "@/components/interview/InterviewMessageBubble";
import { InterviewSetupCard } from "@/components/interview/InterviewSetupCard";

type ChatMessage = { role: "user" | "assistant"; content: string };

const InterviewBotPage = () => {
  const { user } = useAuth();
  const [resumes, setResumes] = useState<{ id: string; file_name: string; extracted_text: string | null }[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [jobRole, setJobRole] = useState("");
  const [finalReport, setFinalReport] = useState<string | null>(null);
  const [interviewEnded, setInterviewEnded] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [listenSecondsLeft, setListenSecondsLeft] = useState(20);
  const [botVoiceEnabled, setBotVoiceEnabled] = useState(true);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const listenStopTimerRef = useRef<number | null>(null);
  const listenCountdownTimerRef = useRef<number | null>(null);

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
    setFinalReport(null);
    setInterviewEnded(false);
  }, [selectedResumeId]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
      if (listenStopTimerRef.current) window.clearTimeout(listenStopTimerRef.current);
      if (listenCountdownTimerRef.current) window.clearInterval(listenCountdownTimerRef.current);
      window.speechSynthesis?.cancel?.();
    };
  }, []);

  const clearListeningTimers = () => {
    if (listenStopTimerRef.current) {
      window.clearTimeout(listenStopTimerRef.current);
      listenStopTimerRef.current = null;
    }
    if (listenCountdownTimerRef.current) {
      window.clearInterval(listenCountdownTimerRef.current);
      listenCountdownTimerRef.current = null;
    }
  };

  const stopVoiceInput = () => {
    recognitionRef.current?.stop?.();
    clearListeningTimers();
    setIsListening(false);
    setListenSecondsLeft(20);
  };

  const speakText = (text: string) => {
    if (!botVoiceEnabled || typeof window === "undefined" || !window.speechSynthesis) return;

    const cleanText = text.replace(/[#*_`>-]/g, "").replace(/\n+/g, " ").trim();
    if (!cleanText) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  };

  const startVoiceInput = () => {
    if (isListening || loading) return;

    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      toast.error("Voice input is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setIsListening(true);
      setListenSecondsLeft(20);

      clearListeningTimers();

      listenStopTimerRef.current = window.setTimeout(() => {
        recognition.stop();
      }, 20000);

      listenCountdownTimerRef.current = window.setInterval(() => {
        setListenSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
      }, 1000);
    };
    recognition.onerror = () => {
      clearListeningTimers();
      setIsListening(false);
      setListenSecondsLeft(20);
      toast.error("Could not capture your voice. Please try again.");
    };
    recognition.onend = () => {
      clearListeningTimers();
      setIsListening(false);
      setListenSecondsLeft(20);
    };
    recognition.onresult = (event: any) => {
      const transcript = Array.from(event.results)
        .map((result: any) => result[0]?.transcript ?? "")
        .join(" ")
        .trim();
      setPrompt(transcript);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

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
    if (!prompt.trim() || !user || !selectedResumeId || !jobRole.trim() || interviewEnded) return;

    stopVoiceInput();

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

      const reply = await runInterviewBot(selectedResume.extracted_text, nextMessages, {
        jobRole: jobRole.trim(),
        mode: "chat",
      });
      const withReply = [...nextMessages, { role: "assistant" as const, content: reply }];
      setMessages(withReply);
      speakText(reply);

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

  const completeInterview = async () => {
    if (!selectedResume?.extracted_text || !messages.length || !jobRole.trim()) {
      toast.error("Start the interview first to generate a report.");
      return;
    }

    setLoading(true);
    try {
      const report = await runInterviewBot(selectedResume.extracted_text, messages, {
        jobRole: jobRole.trim(),
        mode: "report",
      });
      setFinalReport(report);
      setInterviewEnded(true);
      speakText("Interview finished. Your performance report is ready.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate interview report");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <InterviewSetupCard
        resumes={resumes}
        selectedResumeId={selectedResumeId}
        onResumeChange={setSelectedResumeId}
        jobRole={jobRole}
        onJobRoleChange={setJobRole}
      />

      <Card className="border-border/70 bg-card/95 backdrop-blur">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">Live Interview</CardTitle>
          <p className="text-sm text-muted-foreground">
            HR coach asks one question at a time for <span className="font-medium text-foreground">{jobRole || "your selected role"}</span>.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
          <div className="rounded-xl border border-border bg-background/60 p-3">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground">
                Voice mode: {isListening ? `Listening (${listenSecondsLeft}s)` : "Idle"}
              </div>
              <div className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground">
                Bot audio: {botVoiceEnabled ? "On" : "Off"}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" type="button" onClick={() => setQuickPrompt("Ask me the first interview question.")}> 
              <Sparkles className="h-4 w-4" /> First question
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
            <Button variant="outline" size="sm" type="button" onClick={() => setBotVoiceEnabled((prev) => !prev)}>
              {botVoiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {botVoiceEnabled ? "Bot voice on" : "Bot voice off"}
            </Button>
            {isListening ? (
              <Button variant="outline" size="sm" type="button" onClick={stopVoiceInput}>
                <MicOff className="h-4 w-4" /> Stop listening
              </Button>
            ) : (
              <Button variant="outline" size="sm" type="button" onClick={startVoiceInput} disabled={loading || !selectedResumeId || !jobRole.trim()}>
                <Mic className="h-4 w-4" /> Speak answer (20s)
              </Button>
            )}
            <Button variant="hero" size="sm" type="button" onClick={completeInterview} disabled={loading || !messages.length || !jobRole.trim()}>
              <FileText className="h-4 w-4" /> End + report
            </Button>
            </div>
          </div>

          <ScrollArea className="h-[54vh] rounded-xl border border-border bg-background/60" ref={viewportRef}>
            <div className="space-y-3 p-4">
                {messages.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Start with “Ask me the first interview question.”</p>
                ) : (
                  messages.map((message, idx) => (
                    <InterviewMessageBubble key={`msg-${idx}`} role={message.role} content={message.content} />
                  ))
                )}
            </div>
          </ScrollArea>

          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={onSend}>
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Type your answer, or ask: 'Give me an ideal answer to this question'"
              disabled={loading || !selectedResumeId || !jobRole.trim() || interviewEnded}
            />
            <Button type="submit" variant="hero" disabled={loading || !prompt.trim() || !selectedResumeId || !jobRole.trim() || interviewEnded}>
              {loading ? "Sending..." : "Send"}
            </Button>
          </form>

          {!selectedResumeId && <p className="text-xs text-muted-foreground">Select a resume to start interview practice.</p>}
          {!jobRole.trim() && <p className="text-xs text-muted-foreground">Add your target role to personalize interview questions.</p>}
          {interviewEnded && <p className="text-xs text-muted-foreground">Interview ended. Start a new one by changing resume or role.</p>}
        </CardContent>
      </Card>

      {finalReport && (
        <Card className="border-border/70 bg-card/95 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-lg">Interview Performance Report</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-4 text-sm leading-relaxed text-foreground">
              {finalReport}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default InterviewBotPage;
