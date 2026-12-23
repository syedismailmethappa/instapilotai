import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, LoaderCircle, XCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../services/api";
import VioletScene3D from "../components/VioletScene3D";
import { TiltSurface } from "../components/TiltSurface";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Verifying your email address…");

  useEffect(() => {
    const token = params.get("token");
    if (!token) {
      setStatus("error");
      setMessage("The verification link is missing or incomplete.");
      return;
    }
    api
      .post("/auth/verify-email/", { token })
      .then(() => {
        setStatus("success");
        setMessage("Your email address is verified.");
      })
      .catch((ex) => {
        setStatus("error");
        setMessage(ex.response?.data?.detail || "This verification link is invalid or expired.");
      });
  }, [params]);

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#0B050F] px-5 text-[#FFF7FB]">
      <VioletScene3D variant="split" />
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative z-10 w-full max-w-[400px]"
      >
        <TiltSurface
          maxTilt={2.6}
          className="surface-3d rounded-2xl border border-[#E1306C]/30 bg-[#120918]/88 p-8 text-center"
        >
          <div className="relative z-10">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-xl border border-[#E1306C]/25 bg-[#1E1028]">
              {status === "loading" ? (
                <LoaderCircle className="animate-spin text-[#F77737]" size={28} />
              ) : status === "success" ? (
                <CheckCircle2 className="text-[#FCAF45]" size={32} />
              ) : (
                <XCircle className="text-rose-400" size={32} />
              )}
            </span>
            <h1 className="mt-5 text-xl font-semibold">Email verification</h1>
            <p className="mt-2 text-xs leading-5 text-[#C9ADC4]">{message}</p>
            {status !== "loading" && (
              <Link
                className="mt-6 inline-flex min-h-10 items-center justify-center rounded-lg bg-[#C13584] px-5 py-2 text-sm font-semibold text-white shadow-glow transition hover:bg-[#833AB4]"
                to="/login"
              >
                Continue to sign in
              </Link>
            )}
          </div>
        </TiltSurface>
      </motion.div>
    </main>
  );
}
