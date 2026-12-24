import { useState } from "react";
import { motion } from "framer-motion";
import { LockKeyhole } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/api";
import { Button, Input } from "../components/ui";
import VioletScene3D from "../components/VioletScene3D";
import { TiltSurface } from "../components/TiltSurface";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/password/reset/confirm/", { token: params.get("token"), password });
      navigate("/login");
    } catch (ex: any) {
      setError(ex.response?.data?.detail || "Unable to reset password");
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
            <p className="text-xs font-semibold text-[#FCAF45]">Secure reset</p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">Choose a new password</h1>
            <label className="mt-6 block text-xs font-semibold">
              New password
              <div className="relative mt-1.5">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#825E80]" size={16} />
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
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
              {busy ? "Updating…" : "Update password"}
            </Button>
          </form>
        </TiltSurface>
      </motion.div>
    </main>
  );
}
