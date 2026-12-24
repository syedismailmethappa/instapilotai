import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../services/api";
import { Button, Input } from "../components/ui";
import VioletScene3D from "../components/VioletScene3D";
import { TiltSurface } from "../components/TiltSurface";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/password/reset/", { email });
      setDone(true);
    } catch (ex: any) {
      setError(ex.response?.data?.detail || "Unable to send reset email");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#0B050F] px-5 text-[#FFF7FB]">
      <VioletScene3D variant="split" />
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-[400px]"
      >
        <TiltSurface
          maxTilt={2.6}
          className="surface-3d rounded-2xl border border-[#E1306C]/30 bg-[#120918]/88 p-7"
        >
          <form onSubmit={submit} className="relative z-10">
            <Link to="/" className="mb-7 inline-flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#C13584] text-xs font-bold text-white shadow-glow">
                MA
              </span>
              <span className="text-sm font-semibold">Metha Insta Automation</span>
            </Link>
            {done ? (
              <div className="py-4 text-center">
                <CheckCircle2 className="mx-auto text-[#FCAF45]" size={40} />
                <h1 className="mt-4 text-xl font-semibold">Check your inbox</h1>
                <p className="mt-2 text-xs leading-5 text-[#C9ADC4]">
                  If an account exists for {email}, a password reset link has been sent.
                </p>
              </div>
            ) : (
              <>
                <p className="text-xs font-semibold text-[#FCAF45]">Account recovery</p>
                <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">Reset your password</h1>
                <p className="mt-1.5 text-xs text-[#C9ADC4]">
                  Enter your email and we will send you a secure reset link.
                </p>
                <label className="mt-6 block text-xs font-semibold">
                  Email
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#825E80]" size={16} />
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
                {error && (
                  <p className="mt-4 rounded-lg border border-rose-500/35 bg-rose-500/12 p-3 text-xs text-rose-200">
                    {error}
                  </p>
                )}
                <Button type="submit" loading={busy} className="mt-5 w-full shadow-glow">
                  {busy ? "Sending…" : "Send reset link"}
                </Button>
              </>
            )}
            <Link
              className="mt-6 flex items-center justify-center gap-1.5 text-xs font-medium text-[#C9ADC4] hover:text-white"
              to="/login"
            >
              <ArrowLeft size={14} />
              Back to sign in
            </Link>
          </form>
        </TiltSurface>
      </motion.div>
    </main>
  );
}
