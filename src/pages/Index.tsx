import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const HomePage = () => {
  return (
    <div className="container py-5">
      <section className="app-card p-4 p-md-5 text-center position-relative overflow-hidden">
        <div className="position-absolute top-0 start-0 w-100 h-100 opacity-25 hero-gradient animate-pulse-glow" />
        <div className="position-relative">
          <h1 className="display-5 fw-bold mb-3">AI-Powered Resume Analyzer & Interview Prep</h1>
          <p className="lead text-muted mb-4">
            Upload your resume, get ATS insights, match jobs, and practice with an AI HR interviewer.
          </p>
          <div className="d-flex gap-3 justify-content-center flex-wrap">
            <Button asChild variant="hero" size="lg">
              <Link to="/signup">Get Started</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link to="/login">Login</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
