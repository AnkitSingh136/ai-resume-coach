import { useTheme } from "next-themes";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, Upload, Search, MessageSquare, User, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/lib/auth";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/upload", label: "Upload Resume", icon: Upload },
  { to: "/analysis", label: "Analysis", icon: Search },
  { to: "/ats-score", label: "ATS Score", icon: Search },
  { to: "/interview-bot", label: "Interview Bot", icon: MessageSquare },
  { to: "/profile", label: "Profile", icon: User },
];

export const AppShell = () => {
  const { signOut, user } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div className="container-fluid min-vh-100 py-3 py-lg-4 position-relative">
      <div className="position-absolute top-0 start-0 w-100 h-100 pointer-events-none" aria-hidden>
        <div className="position-absolute top-0 start-0 translate-middle-x hero-gradient opacity-30" style={{ width: "20rem", height: "20rem", filter: "blur(42px)", borderRadius: "24px" }} />
        <div className="position-absolute bottom-0 end-0 translate-middle-y hero-gradient opacity-30" style={{ width: "18rem", height: "18rem", filter: "blur(42px)", borderRadius: "24px" }} />
      </div>

      <div className="row g-3 position-relative">
        <aside className="col-12 col-lg-3 col-xl-2">
          <div className="app-card p-3 sticky-top animate-enter" style={{ top: "1rem" }}>
            <Link to="/dashboard" className="text-decoration-none">
              <div className="rounded-3 border-2 border-border bg-background px-3 py-2 mb-3">
                <p className="mb-1 text-uppercase small text-muted">Command Center</p>
                <p className="h6 fw-black mb-0 text-foreground">RESUME OPS AI</p>
              </div>
            </Link>
            <div className="d-grid gap-2">
              {navItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    [
                      "d-flex align-items-center justify-content-start gap-2 rounded-3 border-2 px-3 py-2 text-decoration-none fw-semibold transition-all",
                      isActive
                        ? "border-primary/70 bg-primary/25 text-foreground shadow-soft"
                        : "border-border bg-background text-foreground hover:border-primary/45 hover:bg-secondary/90",
                    ].join(" ")
                  }
                >
                  <Icon size={16} />
                  {label}
                </NavLink>
              ))}
              <Button
                type="button"
                variant="soft"
                className="justify-content-start"
                onClick={async () => {
                  await signOut();
                  navigate("/login");
                }}
              >
                <LogOut size={16} />
                Logout
              </Button>
            </div>
          </div>
        </aside>
        <main className="col-12 col-lg-9 col-xl-10">
          <div className="app-card p-3 p-md-4 mb-3 d-flex flex-column flex-md-row align-items-start align-items-md-center justify-content-between gap-3 animate-fade-in">
            <div>
              <p className="text-muted mb-1 text-uppercase small">Session active</p>
              <h2 className="h5 mb-0 fw-black">{user?.email}</h2>
            </div>
            <div className="d-flex flex-column flex-sm-row align-items-sm-center gap-2">
              <div className="rounded-3 border-2 border-border bg-background px-3 py-2 text-sm text-foreground/85">Neo Brutalist Interview Workspace</div>
              <div className="d-flex align-items-center gap-2 rounded-3 border-2 border-border bg-background px-2 py-1">
                <span className="small text-muted text-uppercase">Theme</span>
                <Select value={theme ?? "dark"} onValueChange={(value) => setTheme(value)}>
                  <SelectTrigger className="h-8 w-[120px] border-0 bg-transparent px-2 text-sm focus:ring-0 focus:ring-offset-0">
                    <SelectValue placeholder="Theme" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dark">Dark</SelectItem>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="system">System</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <div key={location.pathname} className="route-transition">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
