type VoiceListeningPanelProps = {
  isListening: boolean;
  transcript: string;
  micLevel: number;
};

export const VoiceListeningPanel = ({ isListening, transcript, micLevel }: VoiceListeningPanelProps) => {
  const bars = Array.from({ length: 18 }, (_, idx) => {
    const waveSeed = (Math.sin(idx * 0.8) + 1) / 2;
    const dynamicBoost = isListening ? micLevel * (0.6 + waveSeed * 0.8) : 0.15;
    const height = Math.max(16, Math.min(76, 16 + dynamicBoost * 60));
    return { id: `bar-${idx}`, height };
  });

  return (
    <div className="space-y-3 rounded-xl border border-border bg-background/70 p-4 animate-fade-in">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-foreground">Voice Studio</p>
        <span className="rounded-full border border-border bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
          {isListening ? "Listening live" : "Standby"}
        </span>
      </div>

      <div className="flex h-20 items-end gap-1 rounded-lg border border-border bg-card/70 px-3 py-2">
        {bars.map((bar) => (
          <span
            key={bar.id}
            className={`w-full rounded-full bg-primary/80 transition-all duration-200 ${isListening ? "animate-pulse" : "opacity-60"}`}
            style={{ height: `${bar.height}%` }}
          />
        ))}
      </div>

      <div className="rounded-lg border border-border bg-card/80 p-3">
        <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Live transcription preview</p>
        <p className="min-h-10 text-sm leading-relaxed text-foreground">
          {isListening
            ? transcript || "Start speaking... your words will appear here in real time."
            : "Tap Start listening to see your live transcript preview."}
        </p>
      </div>
    </div>
  );
};
