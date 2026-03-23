import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const HomePage = () => {
  return (
    <div className="relative min-h-screen overflow-hidden px-4 py-4 md:px-6 md:py-6">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="hero-gradient absolute -left-20 top-0 h-72 w-72 rounded-full opacity-35 blur-3xl" />
        <div className="hero-gradient absolute -right-24 bottom-0 h-80 w-80 rounded-full opacity-30 blur-3xl" />
      </div>

      <section className="app-card relative mx-auto flex min-h-[calc(100vh-2rem)] max-w-7xl items-center overflow-hidden p-4 md:p-8 lg:p-10 animate-enter">
        <div className="hero-gradient absolute inset-0 opacity-20" />
        <div className="absolute inset-0 bg-background/55" />

        <div className="relative grid w-full gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-7">
            <span className="inline-flex rounded-full border border-border bg-card/80 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-foreground/90">
              Premium AI Career Studio
            </span>

            <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight text-foreground md:text-5xl lg:text-6xl">
              Land better jobs with an AI resume coach + live interview trainer
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-foreground/85 md:text-lg">
              Upload your resume, get ATS-ready feedback, compare with job descriptions, and practice realistic voice interviews with
              instant improvement insights.
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild variant="hero" size="lg">
                <Link to="/signup">Start Free</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/login">Login</Link>
              </Button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-card/70 px-3 py-3">
                <p className="mb-1 text-xs uppercase tracking-wide text-foreground/70">Resume score</p>
                <p className="text-2xl font-bold text-foreground">0-100</p>
              </div>
              <div className="rounded-xl border border-border bg-card/70 px-3 py-3">
                <p className="mb-1 text-xs uppercase tracking-wide text-foreground/70">ATS check</p>
                <p className="text-2xl font-bold text-foreground">Smart</p>
              </div>
              <div className="rounded-xl border border-border bg-card/70 px-3 py-3">
                <p className="mb-1 text-xs uppercase tracking-wide text-foreground/70">Interview mode</p>
                <p className="text-2xl font-bold text-foreground">Voice AI</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="app-card h-full bg-card/75 p-4 md:p-5">
              <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-foreground/80">What you get</p>
              <ul className="mb-0 grid gap-3 text-sm text-foreground/90 md:text-base">
                <li className="rounded-lg border border-border bg-background/50 px-3 py-2">Deep resume analysis + ATS scoring</li>
                <li className="rounded-lg border border-border bg-background/50 px-3 py-2">Job match insights + missing skills map</li>
                <li className="rounded-lg border border-border bg-background/50 px-3 py-2">AI interview bot with voice + transcript</li>
                <li className="rounded-lg border border-border bg-background/50 px-3 py-2">Instant report download for practice review</li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
