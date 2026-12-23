import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button, Input } from "../components/ui";
import VioletScene3D from "../components/VioletScene3D";
import { TiltSurface } from "../components/TiltSurface";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email, password);
      navigate("/app");
    } catch (ex: any) {
      setError(ex.response?.data?.detail || "Unable to sign in. Please check your credentials.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative grid min-h-screen overflow-hidden bg-[#040B07] text-[#F2FAF4] lg:grid-cols-[1.05fr_520px]">
      <VioletScene3D variant="split" />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-gradient-to-r from-[#040B07]/68 via-[#040B07]/32 to-[#040B07]/80"
      />

      <section className="relative z-10 hidden flex-col justify-between p-12 text-white lg:flex">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#16A34A] text-xs font-bold text-white shadow-glow">
            MA
          </span>
          <span className="text-sm font-semibold tracking-tight">Metha AI</span>
        </Link>
        <div className="max-w-md">
          <p className="text-xs font-semibold text-[#BEF264]">Instagram automation platform</p>
          <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-tight">
            Your inbox, Gemini assistant, and Meta workflows in one workspace.
          </h2>
          <p className="mt-4 text-sm leading-6 text-[#CBE7D5]">
            Built on Django REST Framework, PostgreSQL, Fernet-encrypted tokens, and Suggest Mode
            safety controls.
          </p>
          <div className="mt-8 flex items-center gap-2 text-xs text-[#DCFCE7]">
            <ShieldCheck size={16} className="text-[#84CC16]" />
            <span>Protected by tenant-isolated workspace authentication</span>
          </div>
        </div>
        <p className="text-xs text-[#69907A]">© 2026 Metha AI</p>
      </section>

      <section className="relative z-10 grid place-items-center px-5 py-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="w-full max-w-[400px]"
        >
          <TiltSurface
            maxTilt={2.6}
            className="surface-3d rounded-2xl border border-[#22C55E]/30 bg-[#091810]/88 p-7"
          >
            <form onSubmit={submit} className="relative z-10">
              <Link to="/" className="mb-7 flex items-center gap-2.5 lg:hidden">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#16A34A] text-xs font-bold text-white">
                  MA
                </span>
                <span className="text-sm font-semibold">Metha AI</span>
              </Link>
              <p className="text-xs font-semibold text-[#A3E635]">Welcome back</p>
              <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#F4FBF6]">
                Sign in to your workspace
              </h1>
              <p className="mt-1.5 text-xs text-[#8CB39B]">
                Use your work email and password to continue.
              </p>

              <div className="mt-6 space-y-4">
                <label className="block text-xs font-semibold text-[#F2FAF4]">
                  Email
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#69907A]" size={16} />
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="pl-10"
                      required
                    />
                  </div>
                </label>
                <label className="block text-xs font-semibold text-[#F2FAF4]">
                  Password
                  <div className="relative mt-1.5">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#69907A]" size={16} />
                    <Input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="pl-10"
                      required
                    />
                  </div>
                </label>
              </div>

              <div className="mt-3 text-right">
                <Link className="text-xs font-medium text-[#A3E635] hover:underline" to="/forgot-password">
                  Forgot password?
                </Link>
              </div>

              {error && (
                <p className="mt-4 rounded-lg border border-rose-500/35 bg-rose-500/12 p-3 text-xs text-rose-200">
                  {error}
                </p>
              )}

              <Button type="submit" loading={busy} className="mt-5 w-full shadow-glow">
                {busy ? "Signing in…" : "Sign in"}
                {!busy && <ArrowRight size={15} />}
              </Button>

              <p className="mt-6 text-center text-xs text-[#8CB39B]">
                New to Metha AI?{" "}
                <Link className="font-semibold text-[#BEF264] hover:underline" to="/register">
                  Create workspace
                </Link>
              </p>
            </form>
          </TiltSurface>
        </motion.div>
      </section>
    </main>
  );
}
