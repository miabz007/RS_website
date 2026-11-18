import { Icon, type IconName } from "./components/Icon"
import Dashboard from "./pages/Dashboard"
import ModulePage from "./pages/ModulePage"
import ProjectManagement from "./pages/ProjectManagement"
import { useEffect, useState } from "react";
import Login from "./pages/Login";
import Attendance from "./pages/Attendance"
import Leave from "./pages/leave";
import ManageUsers from "./pages/ManageUsers";
import { AttendanceTracker } from "./pages/AttendanceTracker"
import { MonthlyTimesheets } from "./pages/MonthlyTimesheets"

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080";

type AuthUser = {
  user_id: number;
  username: string;
  role: "ADMIN" | "HR" | "BIM_LEADER" | "BIM_MEMBER";
  employee_id: number;
  first_name: string;
  last_name: string;
  department?: string;
  job_title?: string;
};

const navigation: { label: string; icon: IconName }[] = [
  { label: "Dashboard", icon: "grid" },
  { label: "Project Management", icon: "building" },
  { label: "Attendance", icon: "clock" },
  { label: "Attendance Tracker", icon: "chart" },
  { label: "Leave Management", icon: "calendar" },
  // { label: "Employee Management", icon: "tasks" },
  // { label: "Reports", icon: "calendar" },
  { label: "Manage Users", icon: "users" },
]

const descriptions: Record<string, string> = {
  "My Tasks": "View your assignments, deadlines, and progress.",
  Attendance: "Manage check-in, check-out, and attendance records.",
  "Leave Management": "Submit leave applications and track approval status.",
  "Employee Management": "Manage employee profiles, departments, and accounts.",
  "Project Management": "Manage projects, assignments, deadlines, and progress.",
  "Monthly Timesheets": "View and manage your monthly timesheet submissions.",
}

function App() {
  const [activePage, setActivePage] = useState("Dashboard")
  const [showNotice, setShowNotice] = useState(false)
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  async function handleLogout() {
    try {
      const csrfResponse = await fetch(`${API_BASE_URL}/api/auth/csrf`, {
        credentials: "include",
      });

      if (!csrfResponse.ok) {
        throw new Error("Could not initialize secure logout.");
      }

      const { token } = await csrfResponse.json();

      const response = await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: {
          "X-XSRF-TOKEN": token,
        },
      });

      if (!response.ok) {
        throw new Error("Logout failed. Please try again.");
      }

      setCurrentUser(null);
    } catch (error) {
      console.error("Logout error:", error);
      alert("Unable to log out. Please try again.");
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function checkSession() {
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
          method: "GET",
          credentials: "include",
        });

        if (!response.ok) {
          if (!cancelled) setCurrentUser(null);
          return;
        }

        const user: AuthUser = await response.json();

        if (!cancelled) setCurrentUser(user);
      } catch {
        if (!cancelled) setCurrentUser(null);
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    }

    checkSession();

    return () => {
      cancelled = true;
    };
  }, []);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3f5f8]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-[#dfe4ec] border-t-[#246bfd]" />
          <p className="text-sm text-[#7a8495]">
            Loading your workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <Login
        onLoginSuccess={(user) => setCurrentUser(user as AuthUser)}
      />
    );
  }

  const displayName =
    [currentUser.first_name, currentUser.last_name]
      .filter(Boolean)
      .join(" ") || currentUser.username;

  const displayRole =
    currentUser.job_title?.trim() ||
    currentUser.role.replace(/_/g, " ");

  const userInitials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "U";

  return (
    <div className="min-h-screen bg-[#f3f5f8] text-[#172033]">
      {/* Mobile Backdrop overlay when sidebar is open */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/50 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <aside className={`fixed inset-y-0 left-0 z-30 flex w-[248px] flex-col bg-gradient-to-b from-[#1a0303] via-[#260505] to-[#120202] px-5 py-7 text-white transition-transform duration-300 ease-in-out border-r border-[#da2121]/20 shadow-2xl ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}>
        <div className="flex items-center justify-between mb-12">

          <div className="w-full h-full rounded-2xl border border-dashed border-[#ffffff]/60 bg-[#ffffff] flex flex-col items-center justify-center text-center p-2">
            <img
              src="/rslogo.png"
              alt="Redstack MY Logo"
              className="max-h-full max-w-full object-contain"
            />
          </div>
          <button
            type="button"
            onClick={() => setActivePage("Dashboard")}
            className="flex items-center gap-3 px-2 text-left"
          >

          </button>

        </div>

        <span className="text-[21px] font-extrabold tracking-[-0.04em]">
          Redstack MY
        </span>

        {/* Sidebar Toggle Arrow Button (Placed at the middle right edge) */}
        <button
          type="button"
          onClick={() => setIsSidebarOpen((prev) => !prev)}
          aria-label="Toggle Sidebar"
          className="absolute -right-3.5 top-1/2 -translate-y-1/2 z-40 grid h-7 w-7 place-items-center rounded-full border border-[#da2121]/40 bg-[#1a0303] text-[#ff8080] shadow-md transition hover:bg-[#da2121] hover:border-[#da2121] hover:text-white focus-visible:outline-none"
        >
          <svg
            className={`h-3.5 w-3.5 transition-transform duration-300 ${isSidebarOpen ? "rotate-180" : "rotate-0"}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </button>

        <p className="px-3 text-[10px] font-bold tracking-[0.2em] text-[#a07171]">
          WORKSPACE
        </p>

        <nav className="mt-4 space-y-1.5" aria-label="Main navigation">
          {navigation
            .filter(({ label }) =>
              (label !== "Manage Users" || currentUser.role === "ADMIN") &&
              (label !== "Attendance Tracker" ||
                ["ADMIN", "HR"].includes(currentUser.role)) &&
              (label !== "Monthly Timesheets" ||
                ["ADMIN", "HR"].includes(currentUser.role))
            )
            .map(({ label, icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => setActivePage(label)}
                aria-current={activePage === label ? "page" : undefined}
                className={`group flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-[14px] font-semibold transition ${activePage === label
                  ? "bg-gradient-to-r from-[#da2121] to-[#b91c1c] text-white shadow-[0_8px_25px_rgba(218,33,33,0.35)]"
                  : "text-[#c49c9c] hover:bg-white/5 hover:text-white"
                  }`}
              >
                <Icon name={icon} className="h-[19px] w-[19px]" />
                <span>{label}</span>
                {label === "My Tasks" && (
                  <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white">
                    6
                  </span>
                )}
              </button>
            ))}
        </nav>

        <div className="mt-auto">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 px-3 py-2 text-sm font-medium text-[#a07171] hover:text-white transition-colors"
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className={`transition-all duration-300 ${isSidebarOpen ? "lg:pl-[248px]" : "lg:pl-0"}`}>

        <header className="sticky top-0 z-20 border-b border-[#e1e5eb] bg-white/95 backdrop-blur-md">
          <div className="flex min-h-[76px] items-center justify-between gap-4 px-5 py-3 sm:px-8 lg:px-10">
            {/* Current page */}
            <div className="min-w-0 flex-1">
              <span className="text-sm font-extrabold tracking-tight lg:hidden">
                REDSTACK MY
              </span>

              <div className="hidden lg:block">
                <h1 className="truncate text-lg font-extrabold tracking-tight text-[#172033]">
                  {activePage}
                </h1>
                <p className="mt-0.5 text-xs text-[#8b94a5]">
                  Welcome back, {currentUser.first_name || currentUser.username}
                </p>
              </div>
            </div>

            {/* User profile and notifications */}
            <div className="flex shrink-0 items-center gap-3 sm:gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f58c8c] text-xs font-extrabold text-[#000000]"
                  aria-label={`Logged in as ${displayName}`}
                  title={displayName}
                >
                  {userInitials}
                </div>

                <div className="hidden min-w-0 sm:block">
                  <p className="max-w-[180px] truncate text-sm font-bold text-[#172033]">
                    {displayName}
                  </p>
                  <p className="max-w-[180px] truncate text-xs text-[#8b94a5]">
                    {displayRole}
                  </p>
                </div>
              </div>

              <div className="relative">
                <button
                  type="button"
                  aria-label="Notifications"
                  aria-expanded={showNotice}
                  onClick={() => setShowNotice((previous) => !previous)}
                  className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#697489] transition hover:bg-[#f2f5f9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246bfd]"
                >
                  <Icon name="bell" className="h-[19px] w-[19px]" />

                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full border-2 border-white bg-[#f06b55]" />
                </button>

                {showNotice && (
                  <div className="absolute right-0 top-12 z-50 w-[min(288px,calc(100vw-2rem))] rounded-2xl border border-[#e4e8ee] bg-white p-4 shadow-xl">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-bold text-[#172033]">
                        Notifications
                      </p>

                      <button
                        type="button"
                        aria-label="Close notifications"
                        onClick={() => setShowNotice(false)}
                        className="rounded-lg p-1 text-[#7b8494] hover:bg-[#f2f5f9]"
                      >
                        <Icon name="x" className="h-4 w-4" />
                      </button>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-[#7b8494]">
                      Notifications will be connected to the backend later.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-9">
          {activePage === "Dashboard" ? (
            <Dashboard onNavigate={setActivePage} />
          ) : activePage === "Project Management" ? (
            <ProjectManagement currentUser={currentUser} />
          ) : activePage === "Attendance" ? (
            <Attendance />
          ) : activePage === "Leave Management" ? (
            <Leave currentUser={currentUser} />
          ) : activePage === "Manage Users" && currentUser.role === "ADMIN" ? (
            <ManageUsers />
          ) : activePage === "Attendance Tracker" && ["ADMIN", "HR"].includes(currentUser.role) ? (
            <AttendanceTracker onNavigate={setActivePage} />
          ) 
          : activePage === "Monthly Timesheets" && ["ADMIN", "HR"].includes(currentUser.role) ? (
            <MonthlyTimesheets />
          ) : (
            <ModulePage
              title={activePage}
              description={descriptions[activePage] ?? "Manage your workspace."}
            />
          )}
        </main>
      </div>
    </div>
  )
}

export default App