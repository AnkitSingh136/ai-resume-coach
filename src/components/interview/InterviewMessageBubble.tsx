import { Avatar, AvatarFallback } from "@/components/ui/avatar";

type InterviewMessageBubbleProps = {
  role: "user" | "assistant";
  content: string;
};

export const InterviewMessageBubble = ({ role, content }: InterviewMessageBubbleProps) => {
  const isAssistant = role === "assistant";

  return (
    <div className={`flex gap-3 ${isAssistant ? "justify-start" : "justify-end"}`}>
      {isAssistant && (
        <Avatar className="h-8 w-8 border border-border">
          <AvatarFallback className="text-xs font-semibold">HR</AvatarFallback>
        </Avatar>
      )}

      <div
        className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
          isAssistant ? "border border-border bg-card text-card-foreground" : "hero-gradient text-primary-foreground"
        }`}
      >
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide opacity-80">{isAssistant ? "HR Coach" : "You"}</p>
        <p className="whitespace-pre-wrap break-words">{content}</p>
      </div>

      {!isAssistant && (
        <Avatar className="h-8 w-8 border border-border">
          <AvatarFallback className="text-xs font-semibold">YU</AvatarFallback>
        </Avatar>
      )}
    </div>
  );
};
