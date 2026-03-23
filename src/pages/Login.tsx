import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";

const LoginPage = () => {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    const { error } = await signIn(email, password);
    setLoading(false);

    if (error) {
      const normalized = error.toLowerCase();
      if (normalized.includes("email not confirmed") || normalized.includes("email_not_confirmed")) {
        toast.error("Email not confirmed. Please click the confirmation link sent to your inbox.");
      } else {
        toast.error(error);
      }
      return;
    }

    toast.success("Welcome back!");
    navigate("/dashboard");
  };

  return (
    <div className="page-shell">
      <div className="row justify-content-center">
        <div className="col-12 col-lg-10">
          <div className="row g-3 align-items-stretch">
            <div className="col-12 col-lg-6">
              <div className="app-card h-100 p-4 animate-enter">
                <p className="text-muted text-uppercase small mb-2">Welcome back</p>
                <h1 className="h2 fw-black mb-3">Enter your interview command center</h1>
                <p className="mb-0 text-foreground/90">
                  Continue your AI-guided preparation with resume insights, role-fit analytics, and one-to-one voice interviews.
                </p>
              </div>
            </div>

            <div className="col-12 col-lg-6">
              <div className="app-card p-4 animate-enter h-100">
                <p className="text-muted text-uppercase small mb-2">Sign in</p>
                <h2 className="h4 fw-black mb-3">Login to your workspace</h2>
                <form className="d-grid gap-3" onSubmit={onSubmit}>
                  <div>
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  </div>
                  <div>
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" variant="hero" disabled={loading}>
                    {loading ? "Signing in..." : "Login"}
                  </Button>
                </form>
                <p className="mt-3 mb-0 text-foreground/90">
                  No account? <Link to="/signup">Create one</Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
