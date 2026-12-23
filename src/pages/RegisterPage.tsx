import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Building2, CheckCircle2, LockKeyhole, Mail, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button, Input } from "../components/ui";
import VioletScene3D from "../components/VioletScene3D";
import { TiltSurface } from "../components/TiltSurface";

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
          <p className="text-xs font-semibold text-[#BEF264]">30-day free trial</p>
          <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-tight">
            Launch smarter Instagram DM automation in minutes.
          </h2>
          <ul className="mt-6 space-y-3 text-sm text-[#DCFCE7]">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 size={16} className="shrink-0 text-[#84CC16]" />
              Unified 3-column Instagram inbox
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 size={16} className="shrink-0 text-[#84CC16]" />
              Gemini AI replies with safe Suggest Mode default
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 size={16} className="shrink-0 text-[#84CC16]" />
              Visual automation rules, knowledge base, and analytics
            </li>
          </ul>
        </div>
        <p className="text-xs text-[#69907A]">No credit card required · © 2026 Metha AI</p>
      </section>

      <section className="relative z-10 grid place-items-center px-5 py-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="w-full max-w-[420px]"
        >
          <TiltSurface
            maxTilt={2.6}
            className="surface-3d rounded-2xl border border-[#22C55E]/30 bg-[#091810]/88 p-7"
          >
            <form onSubmit={submit} className="relative z-10">
              <Link to="/" className="mb-6 flex items-center gap-2.5 lg:hidden">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#16A34A] text-xs font-bold text-white">
                  MA
                </span>
                <span className="text-sm font-semibold">Metha AI</span>
              </Link>
              <p className="text-xs font-semibold text-[#A3E635]">Get started</p>
              <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#F4FBF6]">
                Create your workspace
              </h1>
              <p className="mt-1.5 text-xs text-[#8CB39B]">
                Set up Metha AI for your team in under a minute.
              </p>

              <div className="mt-6 space-y-3.5">
                {fields.map(({ key, label, icon: Icon, placeholder, required }) => (
                  <label key={key} className="block text-xs font-semibold text-[#F2FAF4]">
                    {label}
                    <div className="relative mt-1.5">
                      <Icon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#69907A]" size={16} />
                      <Input
                        type={key === "password" ? "password" : key === "email" ? "email" : "text"}
                        value={form[key]}
                        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                        placeholder={placeholder}
                        required={required}
                        minLength={key === "password" ? 8 : undefined}
                        className="pl-10"
                      />
                    </div>
                  </label>
                ))}
              </div>

              {error && (
                <p className="mt-4 rounded-lg border border-rose-500/35 bg-rose-500/12 p-3 text-xs text-rose-200">
                  {error}
                </p>
              )}

              <Button type="submit" loading={busy} className="mt-5 w-full shadow-glow">
                {busy ? "Creating workspace…" : "Start free trial"}
                {!busy && <ArrowRight size={15} />}
              </Button>

              <p className="mt-5 text-center text-xs text-[#8CB39B]">
                Already have an account?{" "}
                <Link className="font-semibold text-[#BEF264] hover:underline" to="/login">
                  Sign in
                </Link>
              </p>
            </form>
          </TiltSurface>
        </motion.div>
      </section>
    </main>
  );
}
