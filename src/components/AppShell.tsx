import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { LayoutDashboard, Upload, Search, MessageSquare, User, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/upload", label: "Upload Resume", icon: Upload },
  { to: "/analysis", label: "Analysis", icon: Search },
  { to: "/job-match", label: "Job Match", icon: Search },
  { to: "/interview-bot", label: "Interview Bot", icon: MessageSquare },
  { to: "/profile", label: "Profile", icon: User },
];

export const AppShell = () => {
  const { signOut, user } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="container-fluid min-vh-100 py-3">
      <div className="row g-3">
        <aside className="col-12 col-lg-3 col-xl-2">
          <div className="app-card p-3 sticky-top" style={{ top: "1rem" }}>
            <Link to="/dashboard" className="text-decoration-none">
              <h1 className="h5 fw-bold mb-3">AI Resume Copilot</h1>
            </Link>
            <div className="d-grid gap-2">
              {navItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `btn ${isActive ? "btn-primary" : "btn-light"} d-flex align-items-center justify-content-start gap-2`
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
          <div className="app-card p-3 p-md-4 mb-3 d-flex align-items-center justify-content-between">
            <div>
              <p className="text-muted mb-1">Welcome back</p>
              <h2 className="h5 mb-0">{user?.email}</h2>
            </div>
          </div>
          <Outlet />
        </main>
      </div>
    </div>
  );
};
