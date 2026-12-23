import { useEffect, useState } from "react";
import { CheckCircle2, LoaderCircle, XCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../services/api";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("Verifying your email address...");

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
        setMessage(
          ex.response?.data?.detail || "This verification link is invalid or expired."
        );
      });
  }, [params]);

  return (
    <main className="auth-grid grid min-h-screen place-items-center px-5">
      <div className="w-full max-w-[420px] rounded-3xl border border-slate-200/80 bg-white p-9 text-center shadow-[0_24px_70px_rgba(15,23,42,.10)]">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-slate-50">
          {status === "loading" ? (
            <LoaderCircle className="animate-spin text-brand-600" size={32} />
          ) : status === "success" ? (
            <CheckCircle2 className="text-emerald-500" size={38} />
          ) : (
            <XCircle className="text-rose-500" size={38} />
          )}
        </span>
        <h1 className="mt-6 text-2xl font-bold">Email verification</h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">{message}</p>
        {status !== "loading" && (
          <Link
            className="mt-7 inline-flex rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white"
            to="/login"
          >
            Continue to sign in
          </Link>
        )}
      </div>
    </main>
  );
}
