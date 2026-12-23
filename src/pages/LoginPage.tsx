import { useState } from "react";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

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
    <main className="auth-grid grid min-h-screen lg:grid-cols-[1fr_520px]">
      <section className="hidden flex-col justify-between p-12 lg:flex">
        <Link to="/" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-sm font-bold text-white">
            IP
          </span>
          <span className="text-lg font-bold">InstaPilot AI</span>
        </Link>
        <div className="max-w-xl">
          <blockquote className="text-4xl font-bold leading-tight tracking-tight">
            Your Instagram inbox, conversations, and Gemini AI—finally working together.
          </blockquote>
          <p className="mt-5 text-slate-500">
            Powered by Django REST Framework, PostgreSQL, encrypted Instagram tokens, and human control at every step.
          </p>
        </div>
        <p className="text-sm text-slate-400">© 2026 InstaPilot AI</p>
      </section>
      <section className="grid place-items-center bg-white px-5 py-10 shadow-[-20px_0_60px_rgba(15,23,42,.04)]">
        <form onSubmit={submit} className="w-full max-w-[390px]">
          <div className="mb-8 lg:hidden">
            <Link to="/" className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-sm font-bold text-white">
                IP
              </span>
              <span className="font-bold">InstaPilot AI</span>
            </Link>
          </div>
          <p className="text-sm font-bold text-brand-600">Welcome back</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            Sign in to your workspace
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Sign in with your work email and password.
          </p>

          <label className="mt-6 block text-sm font-semibold">
            Email
            <div className="relative mt-2">
              <Mail className="absolute left-3.5 top-3 text-slate-400" size={18} />
              <input
                className="w-full rounded-xl border border-slate-200 py-3 pl-11 pr-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
              />
            </div>
          </label>
          <label className="mt-4 block text-sm font-semibold">
            Password
            <div className="relative mt-2">
              <LockKeyhole className="absolute left-3.5 top-3 text-slate-400" size={18} />
              <input
                className="w-full rounded-xl border border-slate-200 py-3 pl-11 pr-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
              />
            </div>
          </label>
          <div className="mt-3 text-right">
            <Link className="text-sm font-semibold text-brand-600" to="/forgot-password">
              Forgot password?
            </Link>
          </div>
          {error && (
            <p className="mt-4 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 font-semibold text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
          >
            {busy ? "Signing in..." : "Sign in"}
            <ArrowRight size={18} />
          </button>
          <p className="mt-6 text-center text-sm text-slate-500">
            New to InstaPilot AI?{" "}
            <Link className="font-semibold text-brand-600" to="/register">
              Create a workspace
            </Link>
          </p>
        </form>
      </section>
    </main>
  );
}
