import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const HomePage = () => {
  return (
    <div className="page-shell">
      <section className="app-card p-4 p-md-5 position-relative overflow-hidden animate-enter">
        <div className="position-absolute top-0 start-0 w-100 h-100 opacity-40 hero-gradient animate-pulse-glow" />
        <div className="position-relative row g-4 align-items-center">
          <div className="col-12 col-lg-7">
            <span className="rounded-pill border border-border bg-background/70 px-3 py-1 text-xs text-muted">Premium AI Career Studio</span>
            <h1 className="display-5 fw-bold mt-3 mb-3">AI-Powered Resume Analyzer & Interview Prep</h1>
            <p className="lead text-muted mb-4">
              Upload your resume, get ATS insights, match jobs, and practice with an AI HR interviewer.
            </p>
            <div className="d-flex gap-3 flex-wrap">
              <Button asChild variant="hero" size="lg">
                <Link to="/signup">Get Started</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/login">Login</Link>
              </Button>
            </div>
          </div>

          <div className="col-12 col-lg-5">
            <div className="app-card p-4 bg-background/65">
              <p className="text-muted mb-2">What you get</p>
              <ul className="mb-0 d-grid gap-2">
                <li>Deep resume analysis + ATS scoring</li>
                <li>Role match insights and missing skills</li>
                <li>Live interview coaching with voice mode</li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
