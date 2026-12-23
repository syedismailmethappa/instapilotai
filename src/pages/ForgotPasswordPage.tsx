import { useState } from "react";
import { ArrowLeft, Mail, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../services/api";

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
    <main className="auth-grid grid min-h-screen place-items-center px-5">
      <form
        onSubmit={submit}
        className="w-full max-w-[420px] rounded-3xl border border-slate-200/80 bg-white p-7 shadow-[0_24px_70px_rgba(15,23,42,.10)] sm:p-9"
      >
        <Link
          to="/"
          className="mb-8 flex items-center gap-3"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-xs font-bold text-white">
            IP
          </span>
          <span className="font-bold">InstaPilot AI</span>
        </Link>
        {done ? (
          <div className="py-4 text-center">
            <CheckCircle2
              className="mx-auto text-emerald-500"
              size={48}
            />
            <h1 className="mt-5 text-2xl font-bold">Check your inbox</h1>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              If an account exists for {email}, a password reset link has been
              sent.
            </p>
          </div>
        ) : (
          <>
            <p className="text-sm font-bold text-brand-600">
              Account recovery
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">
              Reset your password
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Enter your email and we’ll send you a secure reset link.
            </p>
            <label className="mt-7 block text-sm font-semibold">
              Email
              <div className="relative mt-2">
                <Mail className="absolute left-3.5 top-3 text-slate-400" size={18} />
                <input
                  className="w-full rounded-xl border border-slate-200 py-3 pl-11 pr-3 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                />
              </div>
            </label>
            {error && (
              <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
                {error}
              </p>
            )}
            <button
              disabled={busy}
              className="mt-5 w-full rounded-xl bg-brand-600 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {busy ? "Sending..." : "Send reset link"}
            </button>
          </>
        )}
        <Link
          className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-slate-600"
          to="/login"
        >
          <ArrowLeft size={16} />
          Back to sign in
        </Link>
      </form>
    </main>
  );
}
