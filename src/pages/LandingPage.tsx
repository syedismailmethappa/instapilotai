import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import VioletScene3D from "../components/VioletScene3D";
import { AviatorSoundButton } from "../components/AviatorSoundButton";

export default function LandingPage() {
  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-clip bg-[#0B050F] text-[#FFF7FB]">
      {/* Real-time 3D Aviator Background */}
      <VioletScene3D variant="hero" />

      {/* Subtle readability gradient over the 3D scene */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-gradient-to-b from-[#0B050F]/60 via-[#0B050F]/35 to-[#0B050F]/80"
      />

      {/* Minimal Top Bar */}
      <header className="glass-panel relative z-20 border-b border-[#E1306C]/20 bg-[#0E0713]/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-8">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2 whitespace-nowrap text-[13px] font-bold tracking-tight text-[#FFF7FB] sm:gap-2.5 sm:text-base"
          >
            <img
              src="/favicon.svg"
              alt="Metha Insta Automation"
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#FCAF45]/45"
            />
            <span className="truncate">Metha Insta Automation</span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <AviatorSoundButton variant="landing" showLabel className="hidden sm:inline-flex" />
            <AviatorSoundButton variant="landing" className="h-9 w-9 sm:hidden" />
            <Link
              to="/register"
              className="btn-violet-gradient inline-flex min-h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110 sm:px-4"
            >
              Start free trial
            </Link>
          </div>
        </div>
      </header>

      {/* Simple Single-Screen Hero */}
      <main className="relative z-10 flex flex-1 items-center">
        <section className="mx-auto w-full max-w-4xl px-5 py-12 text-center sm:px-8 sm:py-20">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto flex max-w-2xl flex-col items-center"
          >
            <h1
              className="font-semibold tracking-tight text-[#FDF5F9]"
              style={{
                fontSize: "clamp(1.85rem, 5.2vw, 3.85rem)",
                lineHeight: 1.08,
                textShadow: "0 10px 36px rgba(0, 0, 0, 0.7)",
              }}
            >
              Automate Instagram conversations without losing the human touch.
            </h1>

            <p className="mt-5 max-w-lg text-sm leading-6 text-[#F0D5E4] sm:text-base sm:leading-7">
              Connect your Instagram account to Metha Insta Automation with Meta Unified Login for
              instant Gemini AI replies.
            </p>

            <div className="mt-8 flex w-full max-w-xs flex-col items-stretch justify-center gap-3 sm:max-w-none sm:flex-row sm:items-center">
              <Link
                to="/register"
                className="btn-violet-gradient inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:brightness-110"
              >
                <span>Start free trial</span>
                <ArrowRight size={16} />
              </Link>
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#E1306C]/40 bg-[#190D22]/80 px-6 py-2.5 text-sm font-semibold text-[#FFF7FB] transition hover:border-[#FCAF45]/60 hover:bg-[#261433]/90"
              >
                Sign in
              </Link>
            </div>
          </motion.div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 border-t border-white/[0.06] py-5 text-center text-xs text-[#C9ADC4]">
        © 2026 Metha Insta Automation
      </footer>
    </div>
  );
}
