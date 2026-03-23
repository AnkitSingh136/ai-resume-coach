import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";

const SignupPage = () => {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    const { error, needsEmailConfirmation } = await signUp(email, password, fullName);
    setLoading(false);

    if (error) {
      toast.error(error);
      return;
    }

    if (needsEmailConfirmation) {
      toast.success("Account created. Please confirm your email, then login.");
      navigate("/login");
      return;
    }

    toast.success("Account created successfully.");
    navigate("/dashboard");
  };

  return (
    <div className="page-shell">
      <div className="row justify-content-center">
        <div className="col-12 col-md-8 col-lg-5">
          <div className="app-card p-4 animate-enter">
            <p className="text-muted text-uppercase small mb-2">Create account</p>
            <h1 className="h3 fw-bold mb-3">Join the premium interview studio</h1>
            <form className="d-grid gap-3" onSubmit={onSubmit}>
              <div>
                <Label htmlFor="full-name">Full name</Label>
                <Input id="full-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>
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
                  required />
                
              </div>
              <Button type="submit" variant="hero" disabled={loading}>
                {loading ? "Creating account..." : "Create account"}
              </Button>
            </form>
            <p className="mt-3 mb-0 text-card-foreground">
              Already have an account? <Link to="/login">Login</Link>
            </p>
          </div>
        </div>
      </div>
    </div>);

};

export default SignupPage;