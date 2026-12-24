import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import VioletScene3D from "../components/VioletScene3D";
import { AviatorSoundButton } from "../components/AviatorSoundButton";
import { TiltSurface } from "../components/TiltSurface";
import instaAutomation3D from "../assets/images/insta_automation_3d_1798137329291.jpg";

const PROCESS_STEPS = [
  { num: "1", title: "Connect", desc: "Link Instagram via Meta Login", color: "from-[#833AB4] to-[#C13584]" },
  { num: "2", title: "AI Reads", desc: "Gemini crafts smart replies", color: "from-[#C13584] to-[#E1306C]" },
  { num: "3", title: "Auto Reply", desc: "Send fast or review drafts", color: "from-[#F77737] to-[#FCAF45]" },
] as const;

export default function LandingPage() {
  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-clip bg-[#0B050F] text-[#FFF7FB]">
      {/* Real-time 3D Aviator Background */}
      <VioletScene3D variant="hero" />

      {/* Subtle readability gradient over the 3D scene */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-gradient-to-b from-[#0B050F]/65 via-[#0B050F]/45 to-[#0B050F]/85"
      />

      {/* Minimal Top Bar */}
      <header className="glass-panel relative z-20 border-b border-[#E1306C]/20 bg-[#0E0713]/82">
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

      {/* Clean Single-Screen Hero + Interactive 3D Process Visual */}
      <main className="relative z-10 flex flex-1 items-center">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
          {/* Left: Headline + Simple 3-Step Process + CTA */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="min-w-0"
          >
            <h1
              className="font-semibold tracking-tight text-[#FDF5F9]"
              style={{
                fontSize: "clamp(1.85rem, 4.4vw, 3.35rem)",
                lineHeight: 1.09,
                textShadow: "0 10px 36px rgba(0, 0, 0, 0.7)",
              }}
            >
              Automate Instagram conversations without losing the human touch.
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-6 text-[#F0D5E4] sm:text-base">
              Connect once with Meta Unified Login and let Gemini AI handle incoming DMs
              automatically.
            </p>

            {/* Compact 3-Step Process */}
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              {PROCESS_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="rounded-xl border border-white/[0.1] bg-[#150B1C]/80 p-2.5 sm:p-3.5"
                >
                  <span
                    className={`inline-grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br ${step.color} text-[11px] font-bold text-white shadow-sm`}
                  >
                    {step.num}
                  </span>
                  <p className="mt-2 text-xs font-semibold text-white sm:text-sm">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-4 text-[#C9ADC4] sm:text-xs">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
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

          {/* Right: Bespoke 3D Automation Flow Image inside Interactive 3D Perspective Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto w-full max-w-lg lg:max-w-none"
          >
            <motion.div
              animate={{ y: [0, -7, 0] }}
              transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
              style={{ perspective: "1200px" }}
            >
              <TiltSurface
                maxTilt={8}
                className="surface-3d overflow-hidden rounded-[26px] border border-[#E1306C]/35 bg-[#0B050F]/92 p-2.5 shadow-[0_28px_70px_-24px_rgba(225,48,108,0.55)] sm:p-3"
              >
                <div className="relative overflow-hidden rounded-[18px]">
                  <img
                    src={instaAutomation3D}
                    alt="3D Instagram DM automation pipeline showing incoming message, Gemini AI processing, and instant reply"
                    className="block aspect-[4/3] w-full object-cover"
                  />
                  {/* Soft warm bottom edge fade */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0B050F]/85 via-[#0B050F]/30 to-transparent"
                  />
                </div>

                {/* Compact Flow Labels Matched to the 3D Picture */}
                <div className="mt-2.5 grid grid-cols-3 gap-1 px-1 pb-1 text-center text-[10px] font-semibold tracking-wide sm:text-xs">
                  <span className="text-[#E2A8FF]">1. DM Arrives</span>
                  <span className="text-[#FF8AB0]">2. Gemini AI</span>
                  <span className="text-[#FCAF45]">3. Instant Reply</span>
                </div>
              </TiltSurface>
            </motion.div>
          </motion.div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 border-t border-white/[0.06] py-4 text-center text-xs text-[#C9ADC4]">
        © 2026 Metha Insta Automation
      </footer>
    </div>
  );
}
