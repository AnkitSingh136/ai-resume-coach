import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type ResumeOption = {
  id: string;
  file_name: string;
};

type InterviewSetupCardProps = {
  resumes: ResumeOption[];
  selectedResumeId: string;
  onResumeChange: (value: string) => void;
  jobRole: string;
  onJobRoleChange: (value: string) => void;
  speechLanguage: string;
  onSpeechLanguageChange: (value: string) => void;
  voiceOptions: { label: string; value: string; gender: "male" | "female" }[];
  selectedVoice: string;
  onVoiceChange: (value: string) => void;
  canStartInterview: boolean;
  isInterviewActive: boolean;
  onStartInterview: () => void;
};

export const InterviewSetupCard = ({
  resumes,
  selectedResumeId,
  onResumeChange,
  jobRole,
  onJobRoleChange,
  speechLanguage,
  onSpeechLanguageChange,
  voiceOptions,
  selectedVoice,
  onVoiceChange,
  canStartInterview,
  isInterviewActive,
  onStartInterview,
}: InterviewSetupCardProps) => {
  return (
    <Card className="border-border/70 bg-card/95 backdrop-blur">
      <CardHeader className="space-y-1 pb-4">
        <CardTitle className="text-xl">AI HR Interview Coach</CardTitle>
        <p className="text-sm text-muted-foreground">
          Start a one-to-one interview session tailored to your selected resume and target job role.
        </p>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        <div>
          <label htmlFor="resume-select" className="mb-2 block text-sm font-medium text-foreground">
            Select Resume
          </label>
          <select
            id="resume-select"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            value={selectedResumeId}
            onChange={(e) => onResumeChange(e.target.value)}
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

        <div>
          <label htmlFor="job-role" className="mb-2 block text-sm font-medium text-foreground">
            Target Job Role
          </label>
          <Input
            id="job-role"
            value={jobRole}
            onChange={(e) => onJobRoleChange(e.target.value)}
            placeholder="e.g., Frontend Developer, Data Analyst, Product Manager"
          />
        </div>

        <div>
          <label htmlFor="speech-language" className="mb-2 block text-sm font-medium text-foreground">
            Speech Language / Accent
          </label>
          <select
            id="speech-language"
            value={speechLanguage}
            onChange={(e) => onSpeechLanguageChange(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <option value="en-US">English (US)</option>
            <option value="en-GB">English (UK)</option>
            <option value="en-IN">English (India)</option>
          </select>
        </div>

        <div>
          <label htmlFor="bot-voice" className="mb-2 block text-sm font-medium text-foreground">
            Interview Bot Voice
          </label>
          <select
            id="bot-voice"
            value={selectedVoice}
            onChange={(e) => onVoiceChange(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <option value="">System default voice</option>
            {voiceOptions.map((voice) => (
              <option key={voice.value} value={voice.value}>
                {voice.label} ({voice.gender})
              </option>
            ))}
          </select>
        </div>

        <Button variant="hero" type="button" onClick={onStartInterview} disabled={!canStartInterview || isInterviewActive}>
          {isInterviewActive ? "Interview in progress" : "Start interview"}
        </Button>
      </CardContent>
    </Card>
  );
};
