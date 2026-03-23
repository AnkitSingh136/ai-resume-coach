import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Download, Mic, MicOff, Sparkles, Square, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { runInterviewBot } from "@/lib/ai";
import { downloadInterviewReport } from "@/lib/interview-report";
import { InterviewMessageBubble } from "@/components/interview/InterviewMessageBubble";
import { InterviewSetupCard } from "@/components/interview/InterviewSetupCard";
import { VoiceListeningPanel } from "@/components/interview/VoiceListeningPanel";

type ChatMessage = { role: "user" | "assistant"; content: string };
type VoiceGender = "male" | "female";
type VoiceOption = { label: string; value: string; gender: VoiceGender };

const MALE_HINTS = /(male|david|mark|alex|daniel|george|james|john|liam|tom|guy|aaron|paul|sam)/i;
const FEMALE_HINTS = /(female|zira|samantha|victoria|karen|aria|linda|eva|serena|emma|sarah|olivia|jenny)/i;

const inferVoiceGender = (name: string): VoiceGender | null => {
  if (FEMALE_HINTS.test(name)) return "female";
  if (MALE_HINTS.test(name)) return "male";
  return null;
};

const formatRemainingTime = (totalSeconds: number) => {
  const mins = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const secs = Math.floor(totalSeconds % 60)
    .toString()
    .padStart(2, "0");
  return `${mins}:${secs}`;
};

const InterviewBotPage = () => {
  const { user } = useAuth();
  const [resumes, setResumes] = useState<{ id: string; file_name: string; extracted_text: string | null }[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [jobRole, setJobRole] = useState("");
  const [finalReport, setFinalReport] = useState<string | null>(null);
  const [interviewActive, setInterviewActive] = useState(false);
  const [interviewEnded, setInterviewEnded] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(30 * 60);
  const [reportDurationMinutes, setReportDurationMinutes] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [micLevel, setMicLevel] = useState(0.08);
  const [botVoiceEnabled, setBotVoiceEnabled] = useState(true);
  const [speechLanguage, setSpeechLanguage] = useState("en-US");
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState("");
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const shouldKeepListeningRef = useRef(false);
  const finalTranscriptRef = useRef("");
  const startedAtRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const dataArrayRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const restartTimeoutRef = useRef<number | null>(null);

  const normalizeTranscript = (value: string) =>
    value
      .replace(/\s+/g, " ")
      .replace(/\s+([,.!?;:])/g, "$1")
      .trim();

  const safeRestartRecognition = (recognition: any, delayMs = 220) => {
    if (restartTimeoutRef.current) {
      window.clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }

    restartTimeoutRef.current = window.setTimeout(() => {
      if (!shouldKeepListeningRef.current || loading || !interviewActive || interviewEnded) return;
      try {
        recognition.start();
      } catch {
        // Ignore InvalidStateError if browser is still auto-restarting
      }
    }, delayMs);
  };

  const selectedResume = useMemo(
    () => resumes.find((item) => item.id === selectedResumeId),
    [resumes, selectedResumeId],
  );

  const voiceOptions = useMemo<VoiceOption[]>(() => {
    const females = availableVoices.filter((voice) => inferVoiceGender(voice.name) === "female").slice(0, 2);
    const males = availableVoices.filter((voice) => inferVoiceGender(voice.name) === "male").slice(0, 2);

    const fillFromRemaining = (target: SpeechSynthesisVoice[], count: number) => {
      if (target.length >= count) return target;
      const used = new Set(target.map((item) => item.voiceURI));
      const extras = availableVoices.filter((voice) => !used.has(voice.voiceURI)).slice(0, count - target.length);
      return [...target, ...extras];
    };

    const fixedFemales = fillFromRemaining(females, 2).slice(0, 2);
    const fixedMales = fillFromRemaining(males, 2).slice(0, 2);

    return [
      ...fixedFemales.map((voice, index) => ({
        label: `Female ${index + 1}: ${voice.name}`,
        value: voice.voiceURI,
        gender: "female" as const,
      })),
      ...fixedMales.map((voice, index) => ({
        label: `Male ${index + 1}: ${voice.name}`,
        value: voice.voiceURI,
        gender: "male" as const,
      })),
    ].slice(0, 4);
  }, [availableVoices]);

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
    if (typeof window === "undefined" || !window.speechSynthesis) return;

    const synth = window.speechSynthesis;
    const loadVoices = () => setAvailableVoices(synth.getVoices());
    loadVoices();
    synth.onvoiceschanged = loadVoices;

    return () => {
      synth.onvoiceschanged = null;
    };
  }, []);

  useEffect(() => {
    if (!voiceOptions.length) return;
    setSelectedVoiceUri((prev) => prev || voiceOptions[0].value);
  }, [voiceOptions]);

  useEffect(() => {
    setMessages([]);
    setSessionId(null);
    setFinalReport(null);
    setInterviewActive(false);
    setInterviewEnded(false);
    setRemainingSeconds(30 * 60);
    setPrompt("");
    setLiveTranscript("");
  }, [selectedResumeId]);

  useEffect(() => {
    if (!interviewActive || interviewEnded) return;

    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [interviewActive, interviewEnded]);

  useEffect(() => {
    if (interviewActive && remainingSeconds === 0) {
      void stopInterview(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSeconds, interviewActive]);

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      if (restartTimeoutRef.current) {
        window.clearTimeout(restartTimeoutRef.current);
        restartTimeoutRef.current = null;
      }
      recognitionRef.current?.stop?.();
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      audioContextRef.current?.close();
      window.speechSynthesis?.cancel?.();
    };
  }, []);

  const stopAudioVisualizer = () => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;

    audioContextRef.current?.close();
    audioContextRef.current = null;
    analyserRef.current = null;
    dataArrayRef.current = null;
    setMicLevel(0.08);
  };

  const startAudioVisualizer = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const audioContext = new AudioContext();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 128;

      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      dataArrayRef.current = dataArray;

      const tick = () => {
        const localAnalyser = analyserRef.current;
        const localDataArray = dataArrayRef.current;
        if (!localAnalyser || !localDataArray) return;

        localAnalyser.getByteFrequencyData(localDataArray);
        const total = localDataArray.reduce((sum, value) => sum + value, 0);
        const average = total / localDataArray.length / 255;
        setMicLevel(Math.max(0.08, Math.min(1, average * 2.2)));

        rafRef.current = window.requestAnimationFrame(tick);
      };

      tick();
    } catch {
      setMicLevel(0.2);
    }
  };

  const stopVoiceInput = () => {
    shouldKeepListeningRef.current = false;
    if (restartTimeoutRef.current) {
      window.clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
    recognitionRef.current?.stop?.();
    stopAudioVisualizer();
    setIsListening(false);
  };

  const speakText = (text: string) => {
    if (!botVoiceEnabled || typeof window === "undefined" || !window.speechSynthesis) return;

    const cleanText = text.replace(/[#*_`>-]/g, "").replace(/\n+/g, " ").trim();
    if (!cleanText) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const selectedVoice = availableVoices.find((voice) => voice.voiceURI === selectedVoiceUri);

    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang;
    }

    utterance.rate = 1;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  };

  const startVoiceInput = () => {
    if (isListening || loading || !interviewActive) return;

    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      toast.error("Voice input is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = speechLanguage;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    shouldKeepListeningRef.current = true;
    finalTranscriptRef.current = normalizeTranscript(prompt);
    setLiveTranscript(normalizeTranscript(prompt));

    recognition.onstart = () => {
      setIsListening(true);
      void startAudioVisualizer();
    };

    recognition.onerror = (event: any) => {
      const errorCode = event?.error as string | undefined;

      if ((errorCode === "no-speech" || errorCode === "aborted") && shouldKeepListeningRef.current) {
        safeRestartRecognition(recognition, 260);
        return;
      }

      if (errorCode === "network" && shouldKeepListeningRef.current) {
        toast.error("Network issue while listening. Retrying...");
        safeRestartRecognition(recognition, 600);
        return;
      }

      shouldKeepListeningRef.current = false;
      stopAudioVisualizer();
      setIsListening(false);
      toast.error("Could not capture your voice properly. Please retry.");
    };

    recognition.onend = () => {
      if (shouldKeepListeningRef.current && !loading && interviewActive && !interviewEnded) {
        safeRestartRecognition(recognition, 160);
        return;
      }

      shouldKeepListeningRef.current = false;
      stopAudioVisualizer();
      setIsListening(false);
    };

    recognition.onresult = (event: any) => {
      let interimTranscript = "";

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result?.[0]?.transcript?.trim() ?? "";
        if (!text) continue;

        if (result.isFinal) {
          finalTranscriptRef.current = normalizeTranscript(`${finalTranscriptRef.current} ${text}`);
        } else {
          interimTranscript = `${interimTranscript} ${text}`.trim();
        }
      }

      const mergedTranscript = normalizeTranscript(`${finalTranscriptRef.current} ${interimTranscript}`);
      setPrompt(mergedTranscript);
      setLiveTranscript(mergedTranscript);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const ensureSession = async () => {
    if (!user) return null;
    if (sessionId) return sessionId;

    const { data, error } = await supabase
      .from("interview_sessions")
      .insert({ user_id: user.id, resume_id: selectedResumeId || null, title: `AI HR Interview - ${jobRole}` })
      .select("id")
      .single();

    if (error) throw error;
    setSessionId(data.id);
    return data.id;
  };

  const sendMessage = async (
    messageText: string,
    options?: { showUserMessage?: boolean; baseMessages?: ChatMessage[]; forceNewSession?: boolean },
  ) => {
    if (!user || !selectedResume?.extracted_text) return null;

    const currentMessages = options?.baseMessages ?? messages;
    const showUserMessage = options?.showUserMessage ?? true;
    const userMessage = { role: "user" as const, content: messageText.trim() };
    const aiInputMessages = [...currentMessages, userMessage];
    const renderMessages = showUserMessage ? aiInputMessages : currentMessages;

    setLoading(true);

    try {
      setMessages(renderMessages);
      setPrompt("");
      setLiveTranscript("");
      finalTranscriptRef.current = "";

      if (options?.forceNewSession) setSessionId(null);

      const sid = await ensureSession();
      if (!sid) throw new Error("Could not start interview session");

      await supabase.from("interview_messages").insert({
        session_id: sid,
        user_id: user.id,
        role: "user",
        content: userMessage.content,
      });

      const reply = await runInterviewBot(selectedResume.extracted_text, aiInputMessages, {
        jobRole: jobRole.trim(),
        mode: "chat",
      });

      const withReply = [...renderMessages, { role: "assistant" as const, content: reply }];
      setMessages(withReply);
      speakText(reply);

      await supabase.from("interview_messages").insert({
        session_id: sid,
        user_id: user.id,
        role: "assistant",
        content: reply,
      });

      return withReply;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Chat failed");
      return null;
    } finally {
      setLoading(false);
    }
  };

  const onStartInterview = async () => {
    if (!selectedResumeId || !jobRole.trim()) {
      toast.error("Select resume and target role first.");
      return;
    }
    if (!selectedResume?.extracted_text) {
      toast.error("Selected resume has no extracted text.");
      return;
    }

    setInterviewEnded(false);
    setFinalReport(null);
    setMessages([]);
    setPrompt("");
    setLiveTranscript("");
    setInterviewActive(true);
    setRemainingSeconds(30 * 60);
    startedAtRef.current = Date.now();

    await sendMessage("Start the interview now and ask the first role-specific question.", {
      showUserMessage: false,
      baseMessages: [],
      forceNewSession: true,
    });
  };

  const onSend = async (event: FormEvent) => {
    event.preventDefault();
    if (!prompt.trim() || !interviewActive || interviewEnded) return;

    stopVoiceInput();
    await sendMessage(prompt.trim());
  };

  const stopInterview = async (autoByTimeLimit = false) => {
    if (!interviewActive) return;

    stopVoiceInput();
    setInterviewActive(false);

    if (!selectedResume?.extracted_text || !messages.length || !jobRole.trim()) {
      setInterviewEnded(true);
      if (autoByTimeLimit) toast.info("Interview ended at 30 minutes.");
      return;
    }

    setLoading(true);
    try {
      const report = await runInterviewBot(selectedResume.extracted_text, messages, {
        jobRole: jobRole.trim(),
        mode: "report",
      });

      const elapsedMs = startedAtRef.current ? Date.now() - startedAtRef.current : 0;
      const durationMinutes = Math.max(1, Math.round(elapsedMs / 60000));

      setFinalReport(report);
      setReportDurationMinutes(durationMinutes);
      setInterviewEnded(true);
      speakText("Interview finished. Your performance report is ready for download.");

      if (autoByTimeLimit) toast.info("Interview ended automatically at 30 minutes.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate interview report");
    } finally {
      setLoading(false);
    }
  };

  const downloadCurrentReport = () => {
    if (!finalReport) return;

    downloadInterviewReport({
      report: finalReport,
      jobRole,
      durationMinutes: reportDurationMinutes || Math.max(1, Math.round((30 * 60 - remainingSeconds) / 60)),
    });
  };

  const setQuickPrompt = (value: string) => {
    setPrompt(value);
  };

  return (
    <div className="space-y-4">
      <InterviewSetupCard
        resumes={resumes}
        selectedResumeId={selectedResumeId}
        onResumeChange={setSelectedResumeId}
        jobRole={jobRole}
        onJobRoleChange={setJobRole}
        speechLanguage={speechLanguage}
        onSpeechLanguageChange={setSpeechLanguage}
        voiceOptions={voiceOptions}
        selectedVoice={selectedVoiceUri}
        onVoiceChange={setSelectedVoiceUri}
        canStartInterview={Boolean(selectedResumeId && jobRole.trim())}
        isInterviewActive={interviewActive}
        onStartInterview={onStartInterview}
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
                Voice mode: {isListening ? "Listening continuously" : "Idle"}
              </div>
              <div className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground">
                Bot audio: {botVoiceEnabled ? "On" : "Off"}
              </div>
              <div className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground">
                Time left: {formatRemainingTime(remainingSeconds)} / 30:00
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" type="button" onClick={() => setQuickPrompt("Ask me the next interview question.")} disabled={!interviewActive}>
                <Sparkles className="h-4 w-4" /> Next question
              </Button>
              <Button
                variant="soft"
                size="sm"
                type="button"
                disabled={!interviewActive}
                onClick={() => setQuickPrompt("Please give me an ideal answer to your last question.")}
              >
                Show ideal answer
              </Button>
              <Button
                variant="soft"
                size="sm"
                type="button"
                disabled={!interviewActive}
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
                <Button variant="outline" size="sm" type="button" onClick={startVoiceInput} disabled={loading || !interviewActive}>
                  <Mic className="h-4 w-4" /> Start listening
                </Button>
              )}
              <Button variant="destructive" size="sm" type="button" onClick={() => void stopInterview(false)} disabled={loading || !interviewActive}>
                <Square className="h-4 w-4" /> Stop interview
              </Button>
            </div>

            <div className="mt-3">
              <VoiceListeningPanel isListening={isListening} transcript={liveTranscript} micLevel={micLevel} />
            </div>
          </div>

          <ScrollArea className="h-[54vh] rounded-xl border border-border bg-background/60" ref={viewportRef}>
            <div className="space-y-3 p-4">
              {messages.length === 0 ? (
                <p className="text-sm text-muted-foreground">Click “Start interview” to begin automatically.</p>
              ) : (
                messages.map((message, idx) => <InterviewMessageBubble key={`msg-${idx}`} role={message.role} content={message.content} />)
              )}
            </div>
          </ScrollArea>

          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={onSend}>
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Type your answer, or ask: 'Give me an ideal answer to this question'"
              disabled={loading || !selectedResumeId || !jobRole.trim() || interviewEnded || !interviewActive}
            />
            <Button type="submit" variant="hero" disabled={loading || !prompt.trim() || !selectedResumeId || !jobRole.trim() || interviewEnded || !interviewActive}>
              {loading ? "Sending..." : "Send"}
            </Button>
          </form>

          {!selectedResumeId && <p className="text-xs text-muted-foreground">Select a resume to start interview practice.</p>}
          {!jobRole.trim() && <p className="text-xs text-muted-foreground">Add your target role to personalize interview questions.</p>}
          {!interviewActive && !interviewEnded && (
            <p className="text-xs text-muted-foreground">Click Start interview to begin the 30-minute session.</p>
          )}
          {interviewEnded && <p className="text-xs text-muted-foreground">Interview ended. Download your report or start a new session.</p>}
        </CardContent>
      </Card>

      {finalReport && (
        <Card className="border-border/70 bg-card/95 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-lg">Interview Performance Report</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground">Role: {jobRole}</div>
              <div className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground">
                Duration: {reportDurationMinutes || Math.max(1, Math.round((30 * 60 - remainingSeconds) / 60))} min
              </div>
            </div>
            <div className="whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-4 text-sm leading-relaxed text-foreground">
              {finalReport}
            </div>
            <Button variant="hero" type="button" onClick={downloadCurrentReport}>
              <Download className="h-4 w-4" /> Download report
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default InterviewBotPage;
