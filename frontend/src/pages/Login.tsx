import { useState, useEffect, useRef, type FormEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";

type LoginProps = {
  onLoginSuccess: (user: Record<string, unknown>) => void;
};

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080";

export default function Login({ onLoginSuccess }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Framer motion button states
  const [btnHovered, setBtnHovered] = useState(false);
  const [rippleList, setRippleList] = useState<number[]>([]);

  const effectiveBtnHovered = btnHovered && !loading;

  // 3D Floating Management Scene Animation Ref & Effect
  const sceneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const cards = scene.querySelectorAll(".floating-card");

    const animateCards = () => {
      cards.forEach((card, index) => {
        const element = card as HTMLElement;
        const time = Date.now() * 0.001;
        const offset = index * 0.5;

        const x = Math.sin(time + offset) * 22;
        const y = Math.cos(time + offset * 1.2) * 16;
        const rotateX = Math.sin(time + offset) * 7;
        const rotateY = Math.cos(time + offset * 0.8) * 10;

        element.style.transform = `
          translate3d(${x}px, ${y}px, 0) 
          rotateX(${rotateX}deg) 
          rotateY(${rotateY}deg)
        `;
      });

      requestAnimationFrame(animateCards);
    };

    const animationFrameId = requestAnimationFrame(animateCards);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    // Trigger ripple effect on submit
    const newRippleId = Date.now();
    setRippleList((prev) => [...prev, newRippleId]);
    setTimeout(() => {
      setRippleList((prev) => prev.filter((id) => id !== newRippleId));
    }, 620);

    try {
      const csrfResponse = await fetch(`${API_BASE_URL}/api/auth/csrf`, {
        method: "GET",
        credentials: "include",
      });

      if (!csrfResponse.ok) {
        throw new Error("Unable to initialize secure login. Please try again.");
      }

      const { token } = await csrfResponse.json();

      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-XSRF-TOKEN": token,
        },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error("Invalid username or password, or account disabled.");
        }

        if (response.status === 403) {
          throw new Error("Security verification failed. Refresh and try again.");
        }

        throw new Error("Login failed. Please try again.");
      }

      const user = await response.json();
      onLoginSuccess(user);
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Cannot reach the server. Check your connection and try again."
          : err instanceof Error
            ? err.message
            : "An unexpected error occurred."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f3f5f8] text-[#111a2c]">
      <div className="grid min-h-screen lg:grid-cols-2">
        {/* Brand panel with Management 3D Moving Animation */}
        <section className="relative hidden overflow-hidden bg-[#1a0303] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
          <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#ff002f]/20 blur-3xl" />
          <div className="absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#ff6b6b]/10 blur-3xl" />

          {/* Top Header */}
          <div className="relative flex items-center gap-3 z-10">
            
            <div>
              <p className="text-lg font-extrabold tracking-tight">
                REDSTACK <span className="text-[#ff000d]">MY</span>
              </p>
              <p className="text-xs tracking-widest text-white/50">
                EMPLOYEE MANAGEMENT
              </p>

              

            <h1 className="text-5xl font-extrabold leading-tight tracking-tight xl:text-6xl">
              Work smarter.
              <br />
              Stay <span className="text-[#ff000d]">connected.</span>
            </h1>

            <p className="mt-6 max-w-md text-base leading-7 text-white/60">
              One workspace for attendance, leave management, projects, and
              your team's daily operations.
            </p>

              
            </div>

            
          </div>

          {/* Center 3D Floating Management Scene */}
          <div className="relative my-auto w-full h-[400px] xl:h-[460px] flex items-center justify-center z-10">
            <div
              ref={sceneRef}
              className="relative w-full h-full perspective-1000 flex items-center justify-center"
              style={{ perspective: "1000px" }}
            >
              {/* Central Hub - Logo Placeholder Container */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-36 h-36 bg-gradient-to-br from-[#55161a] to-[#350b0b] border border-[#350b0b]/50 rounded-3xl shadow-2xl flex items-center justify-center z-10 p-3">

              
                <div className="w-full h-full rounded-2xl border border-dashed border-[#ffffff]/60 bg-[#ffffff] flex flex-col items-center justify-center text-center p-2">
                  <img
                    src="/rslogo.png"
                    alt="Redstack MY Logo"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>

              </div>

              {/* Floating Management Cards */}

              {/* 1. Active Team Card */}
              <div className="floating-card absolute top-6 left-8 w-44 bg-slate-100/90 backdrop-blur border border-white/10 rounded-2xl shadow-xl p-3.5 transform-gpu">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold text-black/70">Active Workforce</span>
                  <span className="h-2 w-2 rounded-full bg-[#ff00d4] animate-pulse" />
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex -space-x-2">
                    <div className="w-6 h-6 rounded-full bg-[#246bfd] flex items-center justify-center text-[10px] font-bold">JD</div>
                    <div className="w-6 h-6 rounded-full bg-purple-600 flex items-center justify-center text-[10px] font-bold">AS</div>
                    <div className="w-6 h-6 rounded-full bg-emerald-600 flex items-center justify-center text-[10px] font-bold">MK</div>
                  </div>
                  <span className="text-xs text-black/80 font-semibold">+42 Online</span>
                </div>
              </div>

              {/* 2. Project Tracking Card */}
              <div className="floating-card absolute top-10 right-6 w-44 bg-slate-100/90 backdrop-blur border border-white/10 rounded-2xl shadow-xl p-3.5 transform-gpu">
                <div className="text-[11px] font-bold text-black/70 mb-1">Project Milestones</div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] text-black/60">
                    <span>Merdeka 118 Asg</span>
                    <span className="text-[#ff0000]">78%</span>
                  </div>
                  <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-[#ff6e6e] rounded-full w-[78%]" />
                  </div>
                </div>
              </div>

              {/* 3. Leave Requests Card */}
              <div className="floating-card absolute bottom-6 left-10 w-44 bg-slate-100/90 backdrop-blur border border-white/10 rounded-2xl shadow-xl p-3.5 transform-gpu">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold text-black/70">Leave Requests</span>
                  <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] text-amber-900 font-bold">3 Pending</span>
                </div>
                <div className="text-[10px] text-black/60">Awaiting manager approval</div>
              </div>

              {/* 4. Attendance Metric Card */}
              <div className="floating-card absolute bottom-10 right-8 w-40 bg-slate-100/90 backdrop-blur border border-white/10 rounded-2xl shadow-xl p-3.5 transform-gpu">
                <div className="text-[11px] font-bold text-black/70 mb-1">Attendance Rate</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-extrabold text-[#fd0000]">98.4%</span>
                  <span className="text-[10px] text-[#fd0000]">↑ This week</span>
                </div>
              </div>

              {/* Connecting Lines */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-20">
                <defs>
                  <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fd0000" stopOpacity="0.2" />
                    <stop offset="50%" stopColor="#ff0000" stopOpacity="0.6" />
                    <stop offset="100%" stopColor="#ff0000" stopOpacity="0.2" />
                  </linearGradient>
                </defs>
                <line x1="50%" y1="50%" x2="25%" y2="25%" stroke="url(#lineGradient)" strokeWidth="1.5" className="animate-pulse" />
                <line x1="50%" y1="50%" x2="75%" y2="28%" stroke="url(#lineGradient)" strokeWidth="1.5" className="animate-pulse" style={{ animationDelay: '0.5s' }} />
                <line x1="50%" y1="50%" x2="28%" y2="75%" stroke="url(#lineGradient)" strokeWidth="1.5" className="animate-pulse" style={{ animationDelay: '1s' }} />
                <line x1="50%" y1="50%" x2="72%" y2="75%" stroke="url(#lineGradient)" strokeWidth="1.5" className="animate-pulse" style={{ animationDelay: '1.5s' }} />
              </svg>

              {/* Background Particles */}
              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                {[...Array(15)].map((_, i) => (
                  <div
                    key={i}
                    className="absolute w-1 h-1 bg-[#5ee5b5]/30 rounded-full animate-pulse"
                    style={{
                      left: `${Math.random() * 100}%`,
                      top: `${Math.random() * 100}%`,
                      animationDelay: `${Math.random() * 3}s`,
                      animationDuration: `${2 + Math.random() * 3}s`
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Footer Text */}
          <p className="relative text-xs text-white/35 z-10">
            REDSTACK MY · INTERNAL WORKSPACE
          </p>
        </section>

        {/* Login form */}
        <section className="flex items-center justify-center px-5 py-10 sm:px-10">
          <div className="w-full max-w-md">
            <div className="mb-10 flex items-center gap-3 lg:hidden">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0b1735] text-lg font-extrabold text-white">
                R
              </div>
              <div>
                <p className="font-extrabold tracking-tight">
                  REDSTACK <span className="text-[#246bfd]">MY</span>
                </p>
                <p className="text-[10px] tracking-widest text-[#7a8495]">
                  EMPLOYEE MANAGEMENT
                </p>
              </div>
            </div>

            <div className="mb-8">
              <p className="mb-3 text-xs font-bold tracking-[0.2em] text-[#ff0000]">
                WELCOME BACK
              </p>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Sign in to your account
              </h2>
              <p className="mt-3 text-sm leading-6 text-[#7a8495]">
                Enter your company credentials to access your workspace.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="username"
                  className="mb-2 block text-sm font-semibold"
                >
                  Username
                </label>
                <input
                  id="username"
                  name="username"
                  autoComplete="username"
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  className="w-full rounded-xl border border-[#dfe4ec] bg-white px-4 py-3.5 text-sm outline-none transition placeholder:text-[#a0a8b5] focus:border-[#246bfd] focus:ring-4 focus:ring-[#246bfd]/10"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="text-sm font-semibold"
                  >
                    Password
                  </label>
                </div>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-[#dfe4ec] bg-white px-4 py-3.5 pr-20 text-sm outline-none transition placeholder:text-[#a0a8b5] focus:border-[#246bfd] focus:ring-4 focus:ring-[#246bfd]/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-3 text-xs font-semibold text-[#7a8495] hover:text-[#246bfd]"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              {/* Animated Interactive Framer Motion Button */}
              <motion.button
                type="submit"
                onHoverStart={() => setBtnHovered(true)}
                onHoverEnd={() => setBtnHovered(false)}
                disabled={loading}
                whileTap={!loading ? { scale: 0.982 } : {}}
                style={{
                  width: "100%",
                  position: "relative",
                  overflow: "hidden",
                  height: 52,
                  borderRadius: 12,
                  background: "linear-gradient(135deg, #da2121 0%, #cc1717 60%, #9c0c0c 100%)",
                  border: "none",
                  color: "white",
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: loading ? "default" : "pointer",
                  userSelect: "none",
                  outline: "none",
                  fontFamily: "inherit",
                }}
                animate={{
                  boxShadow: effectiveBtnHovered
                    ? "0 0 0 1px rgba(253, 36, 36, 0.55), 0 10px 32px rgba(253, 36, 36, 0.4), 0 4px 12px rgba(229, 24, 24, 0.3)"
                    : loading
                      ? "0 4px 18px rgba(253, 36, 36, 0.18)"
                      : "0 4px 20px rgba(253, 36, 36, 0.25), 0 2px 8px rgba(229, 24, 24, 0.2)",
                  y: effectiveBtnHovered && !loading ? -2 : 0,
                  filter: loading
                    ? ["brightness(1)", "brightness(1.10)", "brightness(1)"]
                    : "brightness(1)",
                }}
                transition={
                  loading
                    ? { filter: { duration: 2.4, repeat: Infinity, ease: "easeInOut" }, default: { duration: 0.16 } }
                    : { duration: 0.16 }
                }
              >
                {/* Shimmer sweep */}
                <motion.div
                  key={effectiveBtnHovered ? "shimmer-on" : "shimmer-off"}
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    width: "100%",
                    background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.18) 50%, transparent 100%)",
                    pointerEvents: "none",
                  }}
                  initial={{ x: "-100%" }}
                  animate={{ x: effectiveBtnHovered ? "200%" : "-100%" }}
                  transition={effectiveBtnHovered ? { duration: 0.48, ease: "easeInOut" } : { duration: 0 }}
                />

                {/* Border glow overlay (hover) */}
                <AnimatePresence>
                  {effectiveBtnHovered && (
                    <motion.div
                      key="border-glow"
                      style={{
                        position: "absolute",
                        inset: -1,
                        borderRadius: 13,
                        border: "1px solid rgba(147,197,253,0.6)",
                        pointerEvents: "none",
                      }}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                    />
                  )}
                </AnimatePresence>

                {/* Ripples */}
                {rippleList.map((id) => (
                  <motion.span
                    key={id}
                    style={{
                      position: "absolute",
                      width: 90,
                      height: 90,
                      left: "calc(50% - 45px)",
                      top: "calc(50% - 45px)",
                      borderRadius: "50%",
                      background: "rgba(255,255,255,0.2)",
                      pointerEvents: "none",
                    }}
                    initial={{ scale: 0, opacity: 0.55 }}
                    animate={{ scale: 5.5, opacity: 0 }}
                    transition={{ duration: 0.62, ease: "easeOut" }}
                  />
                ))}

                {/* Button content / loader */}
                <AnimatePresence mode="wait">
                  {loading ? (
                    <motion.div
                      key="loading-content"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 10,
                        position: "relative",
                        zIndex: 1,
                      }}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.22 }}
                    >
                      <motion.div
                        style={{
                          width: 17,
                          height: 17,
                          borderRadius: "50%",
                          flexShrink: 0,
                          border: "2px solid rgba(255,255,255,0.25)",
                          borderTopColor: "rgba(255,255,255,0.95)",
                        }}
                        animate={{ rotate: 360 }}
                        transition={{ duration: 0.70, repeat: Infinity, ease: "linear" }}
                      />
                      <span style={{ color: "rgba(255,255,255,0.85)", fontSize: 14 }}>
                        Signing in...
                      </span>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="cta-text"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        position: "relative",
                        zIndex: 1,
                      }}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.22 }}
                    >
                      <span>Sign in to workspace</span>
                      <span aria-hidden="true">→</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.button>
            </form>

            <div className="mt-8 flex items-start gap-3 rounded-xl border border-[#e4e8ef] bg-white/70 p-4">
              <span className="mt-0.5 text-[#246bfd]" aria-hidden="true">
                ◈
              </span>
              <p className="text-xs leading-5 text-[#7a8495]">
                This workspace is for authorized company personnel. Your
                account permissions determine which information and features
                you can access.
              </p>
            </div>

            <p className="mt-8 text-center text-xs text-[#9aa2af]">
              © {new Date().getFullYear()} Redstack MY. Internal use only - Developed by IARS
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}