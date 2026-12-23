import { useState } from "react";
import { ArrowRight, Building2, LockKeyhole, Mail, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    email: "",
    password: "",
    organization_name: "",
    display_name: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await register(form);
      navigate("/app");
    } catch (ex: any) {
      const data = ex.response?.data;
      const message =
        data?.detail ||
        (data?.email && data.email[0]) ||
        (data?.password && data.password[0]) ||
        "Unable to register. Please verify all fields.";
      setError(String(message));
    } finally {
      setBusy(false);
    }
  }

  const fields = [
    { key: "organization_name", label: "Organization name", icon: Building2, placeholder: "Acme Studio", required: true },
    { key: "display_name", label: "Your name", icon: UserRound, placeholder: "Alex Morgan", required: false },
    { key: "email", label: "Work email", icon: Mail, placeholder: "alex@company.com", required: true },
    { key: "password", label: "Password", icon: LockKeyhole, placeholder: "Minimum 8 characters", required: true },
  ] as const;

  return (
    <main className="auth-grid grid min-h-screen lg:grid-cols-[1fr_560px]">
      <section className="hidden flex-col justify-between p-12 lg:flex">
        <Link to="/" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-sm font-bold text-white">IP</span>
          <span className="text-lg font-bold">InstaPilot AI</span>
        </Link>
        <div className="max-w-xl">
          <p className="text-sm font-bold uppercase tracking-[.18em] text-brand-600">30-day free trial</p>
          <h1 className="mt-4 text-5xl font-bold leading-tight tracking-tight">Build better conversations on Instagram.</h1>
          <ul className="mt-7 space-y-3 text-sm text-slate-600">
            <li>✓ One unified Instagram inbox</li>
            <li>✓ Gemini AI replies with Suggest Mode default</li>
            <li>✓ DM & comment automation, knowledge base, and real analytics</li>
          </ul>
        </div>
        <p className="text-sm text-slate-400">No credit card required</p>
      </section>
      <section className="grid place-items-center overflow-y-auto bg-white px-5 py-8 shadow-[-20px_0_60px_rgba(15,23,42,.04)]">
        <form onSubmit={submit} className="w-full max-w-[420px]">
          <div className="mb-6 lg:hidden">
            <Link to="/" className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-sm font-bold text-white">IP</span>
              <span className="font-bold">InstaPilot AI</span>
            </Link>
          </div>
          <p className="text-sm font-bold text-brand-600">Create your workspace</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Start your free trial</h1>
          <p className="mt-2 text-sm text-slate-500">Set up your organization in less than a minute.</p>

          <div className="mt-6 space-y-3">
            {fields.map(({ key, label, icon: Icon, placeholder, required }) => (
              <label key={key} className="block text-sm font-semibold">
                {label}
                <div className="relative mt-1.5">
                  <Icon className="absolute left-3.5 top-3 text-slate-400" size={18} />
                  <input
                    className="w-full rounded-xl border border-slate-200 py-3 pl-11 pr-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
                    type={key === "password" ? "password" : key === "email" ? "email" : "text"}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    placeholder={placeholder}
                    required={required}
                    minLength={key === "password" ? 8 : undefined}
                  />
                </div>
              </label>
            ))}
          </div>
          {error && (
            <p className="mt-4 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 font-semibold text-white shadow-lg shadow-brand-600/20 hover:bg-brand-700 disabled:opacity-60"
          >
            {busy ? "Creating workspace..." : "Start free trial"}
            <ArrowRight size={18} />
          </button>
          <p className="mt-5 text-center text-sm text-slate-500">
            Already have an account?{" "}
            <Link className="font-semibold text-brand-600" to="/login">
              Sign in
            </Link>
          </p>
        </form>
      </section>
    </main>
  );
}
