import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const HomePage = () => {
  return (
    <div className="relative min-h-screen overflow-hidden px-4 py-4 md:px-6 md:py-6">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="hero-gradient absolute -left-20 top-0 h-72 w-72 opacity-30 blur-3xl" style={{ borderRadius: "30px" }} />
        <div className="hero-gradient absolute -right-24 bottom-0 h-80 w-80 opacity-30 blur-3xl" style={{ borderRadius: "30px" }} />
      </div>

      <section className="app-card relative mx-auto flex min-h-[calc(100vh-2rem)] max-w-7xl items-center overflow-hidden p-4 md:p-8 lg:p-10 animate-enter">
        <div className="hero-gradient absolute inset-0 opacity-20" />
        <div className="absolute inset-0 bg-background/70" />

        <div className="relative grid w-full gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-7">
            <span className="inline-flex rounded-md border-2 border-border bg-card px-3 py-1 text-xs font-black uppercase tracking-wide text-foreground">
              AI INTERVIEW OPERATING SYSTEM
            </span>

            <h1 className="mt-4 max-w-3xl text-4xl font-black leading-tight text-foreground md:text-5xl lg:text-6xl">
              Turn your resume into a high-impact hiring strategy.
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-foreground md:text-lg">
              Get scoring, ATS diagnostics, role matching, and one-to-one AI interview simulation with voice responses and instant
              coaching reports.
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild variant="hero" size="lg">
                <Link to="/signup">Launch Your Interview</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/login">Sign In</Link>
              </Button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border-2 border-border bg-card px-3 py-3">
                <p className="mb-1 text-xs uppercase tracking-wide text-foreground/80">Resume score</p>
                <p className="text-2xl font-black text-foreground">0-100</p>
              </div>
              <div className="rounded-lg border-2 border-border bg-card px-3 py-3">
                <p className="mb-1 text-xs uppercase tracking-wide text-foreground/80">ATS check</p>
                <p className="text-2xl font-black text-foreground">Smart</p>
              </div>
              <div className="rounded-lg border-2 border-border bg-card px-3 py-3">
                <p className="mb-1 text-xs uppercase tracking-wide text-foreground/80">Interview mode</p>
                <p className="text-2xl font-black text-foreground">Voice AI</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="app-card h-full bg-card p-4 md:p-5">
              <p className="mb-3 text-sm font-black uppercase tracking-wide text-foreground">Mission control</p>
              <ul className="mb-0 grid gap-3 text-sm text-foreground md:text-base">
                <li className="rounded-lg border-2 border-border bg-background px-3 py-2">Deep resume analysis + ATS scoring</li>
                <li className="rounded-lg border-2 border-border bg-background px-3 py-2">Role-fit insights + missing skills heatmap</li>
                <li className="rounded-lg border-2 border-border bg-background px-3 py-2">Voice interview simulation + live transcript</li>
                <li className="rounded-lg border-2 border-border bg-background px-3 py-2">Exportable coaching report with next steps</li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
