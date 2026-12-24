import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  MessageSquareText,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import VioletScene3D from "../components/VioletScene3D";
import { AviatorSoundButton } from "../components/AviatorSoundButton";
import { TiltSurface } from "../components/TiltSurface";

const PILLARS = [
  {
    icon: MessageSquareText,
    title: "Unified Instagram Inbox",
    copy: "Three-column messaging workspace with real-time webhook sync, unread filtering, conversation search, and instant human handover.",
  },
  {
    icon: Bot,
    title: "Gemini AI Assistant",
    copy: "Generate context-aware replies grounded in your business profile, knowledge base, tone rules, and live conversation history.",
  },
  {
    icon: Workflow,
    title: "Visual Automation Rules",
    copy: "Configure DM keyword detection, comment automation, and safe Suggest Mode or confirmed Auto Mode execution paths.",
  },
  {
    icon: ShieldCheck,
    title: "Enterprise Security",
    copy: "Multi-tenant workspaces, Fernet-encrypted Meta Unified Login tokens, role-based access, and full PostgreSQL audit trails.",
  },
];

export default function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0B050F] text-[#FFF7FB]">
      {/* Real-time 3D WebGL Violet-Black Background */}
      <VioletScene3D variant="hero" />

      {/* Subtle directional readability scrim on left edge for hero typography */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-gradient-to-b from-[#0B050F]/65 via-[#0B050F]/35 to-[#0B050F]/85"
      />

      {/* Clean 3-Zone Top Bar (Obsidian Glass) */}
      <header className="glass-panel sticky top-0 z-30 border-b border-[#E1306C]/20 bg-[#0E0713]/88">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-8 sm:px-8">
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

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#C9ADC4] md:flex">
            <a href="#platform" className="whitespace-nowrap transition hover:text-white">
              Platform
            </a>
            <a href="#workflow" className="whitespace-nowrap transition hover:text-white">
              Workflow
            </a>
            <a href="#security" className="whitespace-nowrap transition hover:text-white">
              Security
            </a>
            <Link to="/login" className="whitespace-nowrap transition hover:text-white">
              Sign in
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <AviatorSoundButton variant="landing" showLabel className="hidden sm:inline-flex" />
            <AviatorSoundButton variant="landing" className="h-9 w-9 sm:hidden" />
            <Link
              to="/register"
              className="inline-flex min-h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[#C13584] px-4 py-2 text-xs font-semibold text-white shadow-glow transition hover:bg-[#833AB4]"
            >
              Start free trial
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* 3D Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pb-14 pt-12 sm:px-8 sm:pt-20 lg:pb-24 lg:pt-24">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl"
          >
            <p className="text-xs font-semibold tracking-wide text-[#FCAF45]">
              Meta Unified Login · Google Gemini · PostgreSQL
            </p>
            <h1
              className="mt-5 font-semibold tracking-tight text-[#FDF5F9]"
              style={{
                fontSize: "clamp(1.75rem, 5.2vw, 4.15rem)",
                lineHeight: 1.1,
                textShadow: "0 10px 40px rgba(0, 0, 0, 0.65)",
              }}
            >
              Automate Instagram conversations without losing the human touch.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-[#F0D5E4] sm:text-lg">
              Connect your Instagram Professional account to <strong className="font-semibold text-white">Metha Insta Automation</strong> through Meta Unified Login so you can:
            </p>
            <ul className="mt-4 max-w-2xl space-y-2.5 text-sm leading-6 text-[#F0D5E4]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#FCAF45]" />
                <span><strong className="font-semibold text-white">Sync Incoming DMs in Real Time:</strong> Manage all customer messages in one unified inbox.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#F77737]" />
                <span><strong className="font-semibold text-white">Draft &amp; Send Smart Replies:</strong> Generate brand-accurate Gemini AI responses from your knowledge base and chat history.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#E1306C]" />
                <span><strong className="font-semibold text-white">Automate Comments &amp; Keywords:</strong> Reply instantly to common questions, leads, and comment triggers.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#C13584]" />
                <span><strong className="font-semibold text-white">Keep Full Control &amp; Security:</strong> Start safely in Suggest Mode, switch to Auto Mode anytime, with encrypted Meta tokens and one-click human takeover.</span>
              </li>
            </ul>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                to="/register"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#C13584] px-6 py-2.5 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 hover:bg-[#833AB4]"
              >
                Start 30-day free trial
                <ArrowRight size={16} />
              </Link>
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center rounded-lg border border-[#E1306C]/35 bg-[#190D22]/82 px-5 py-2.5 text-sm font-semibold text-[#FFF7FB] transition hover:border-[#F77737]/60 hover:bg-[#1E1028]/90"
              >
                Sign in
              </Link>
            </div>
            <p className="mt-4 text-xs text-[#C9ADC4]">
              No credit card required · Suggest Mode enabled by default
            </p>
          </motion.div>

          {/* 3D Perspective Interactive Workspace Preview */}
          <motion.div
            initial={{ opacity: 0, y: 26 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="mt-16"
          >
            <TiltSurface
              maxTilt={3.2}
              className="surface-3d overflow-hidden rounded-2xl border border-[#E1306C]/30 bg-[#120918]/88"
            >
              <div className="relative z-10 flex items-center justify-between border-b border-[#E1306C]/20 bg-[#0E0713]/90 px-4 py-2.5 text-xs text-[#C9ADC4]">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#3E2052]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#3E2052]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#3E2052]" />
                </div>
                <span className="truncate font-mono text-[11px] text-[#FFD280]">app.metha.ai/inbox</span>
                <span className="hidden text-[11px] font-medium text-[#F77737] sm:inline">Live workspace layout</span>
              </div>
              <div className="relative z-10 grid divide-y divide-[#E1306C]/15 md:grid-cols-[230px_1fr_240px] md:divide-x md:divide-y-0">
                <div className="space-y-2 p-4">
                  <p className="text-[11px] font-semibold text-[#C9ADC4]">Conversations</p>
                  {["@aria.studio", "@kieran.shop", "@nina.beauty"].map((handle, i) => (
                    <div
                      key={handle}
                      className={`rounded-lg border p-2.5 text-xs ${
                        i === 0
                          ? "border-[#E1306C]/45 bg-[#261433]/85 text-[#FFF7FB]"
                          : "border-transparent bg-[#190D22]/75 text-[#C9ADC4]"
                      }`}
                    >
                      <p className="font-semibold">{handle}</p>
                      <p className="mt-0.5 truncate opacity-80">
                        {i === 0
                          ? "Do you ship internationally?"
                          : i === 1
                            ? "Thanks for the quick reply!"
                            : "Pricing for the starter kit?"}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    <div className="max-w-[78%] rounded-2xl rounded-tl-md border border-[#E1306C]/20 bg-[#190D22]/90 px-3.5 py-2.5 text-xs leading-5 text-[#FCEFF6]">
                      Hi! Do you ship internationally and how long does delivery take?
                    </div>
                    <div className="ml-auto max-w-[82%] rounded-2xl rounded-tr-md border border-[#E1306C]/45 bg-[#2B1639]/90 px-3.5 py-2.5 text-xs leading-5 text-[#FFF7FB] shadow-sm">
                      <p className="mb-1 text-[10px] font-semibold text-[#FFD280]">
                        Gemini AI · Draft ready for review
                      </p>
                      Yes, we ship worldwide in 5–8 business days with full tracking included on
                      all orders over $50.
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-[#E1306C]/25 bg-[#0E0713]/85 px-3 py-2 text-xs text-[#C9ADC4]">
                    <span>Approve or edit reply before sending…</span>
                    <span className="rounded-md bg-[#C13584] px-2.5 py-1 text-[11px] font-semibold text-white">
                      Send
                    </span>
                  </div>
                </div>
                <div className="space-y-3 p-4 text-xs">
                  <p className="text-[11px] font-semibold text-[#C9ADC4]">Automation status</p>
                  <div className="space-y-2.5 text-[#FAD9EC]">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={14} className="text-[#FCAF45]" />
                      <span>24h Meta window active</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={14} className="text-[#F77737]" />
                      <span>Knowledge base matched</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={14} className="text-[#FCAF45]" />
                      <span>Human takeover ready</span>
                    </div>
                  </div>
                </div>
              </div>
            </TiltSurface>
          </motion.div>
        </section>

        {/* 3D Capability Cards */}
        <section id="platform" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#FCAF45]">Platform architecture</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#FDF5F9]">
              Everything required to run Instagram support at scale
            </h2>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {PILLARS.map(({ icon: Icon, title, copy }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.32, delay: i * 0.05 }}
              >
                <TiltSurface
                  maxTilt={4.5}
                  className="surface-3d h-full rounded-xl border border-[#E1306C]/22 bg-[#120918]/84 p-6 transition hover:border-[#F77737]/50"
                >
                  <div className="relative z-10">
                    <span className="grid h-10 w-10 place-items-center rounded-lg border border-[#E1306C]/30 bg-[#261433] text-[#FFD280]">
                      <Icon size={19} />
                    </span>
                    <h3 className="mt-5 text-base font-semibold text-[#FFF7FB]">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-[#C9ADC4]">{copy}</p>
                  </div>
                </TiltSurface>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Workflow Summary */}
        <section id="workflow" className="border-y border-[#E1306C]/20 bg-[#0E0713]/72 py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
              <div>
                <p className="text-xs font-semibold text-[#FCAF45]">How it works</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#FDF5F9]">
                  Built around control, reliability, and clear logs.
                </h2>
                <p className="mt-4 text-sm leading-6 text-[#C9ADC4]">
                  Every DM received via Meta webhook or manual sync flows through the same
                  deduplicated pipeline: validate 24-hour window, assemble business knowledge, call
                  Google Gemini, and either draft for review or send automatically.
                </p>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                {[
                  ["01. Connect account", "Authorize via Meta Unified Login with encrypted token storage."],
                  ["02. Add knowledge", "Upload FAQs, policies, and business instructions in PostgreSQL."],
                  ["03. Choose your mode", "Start with Suggest Mode drafts or enable confirmed Auto Mode."],
                  ["04. Monitor results", "Track real message volume, AI replies, and automation logs."],
                ].map(([heading, desc]) => (
                  <TiltSurface
                    key={heading}
                    maxTilt={4}
                    className="surface-3d rounded-xl border border-[#E1306C]/20 bg-[#150B1C]/86 p-5"
                  >
                    <div className="relative z-10">
                      <p className="text-sm font-semibold text-[#FFF7FB]">{heading}</p>
                      <p className="mt-1.5 text-xs leading-5 text-[#C9ADC4]">{desc}</p>
                    </div>
                  </TiltSurface>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Closing 3D CTA */}
        <section id="security" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <TiltSurface
            maxTilt={2.5}
            className="surface-3d flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#E1306C]/35 bg-[#190D22]/88 p-8 text-white sm:p-12 md:flex-row md:items-center"
          >
            <div className="relative z-10 max-w-xl">
              <p className="text-xs font-semibold text-[#FFD280]">Ready to launch</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Bring your Instagram DM operations into one 3D obsidian workspace.
              </h2>
              <p className="mt-2 text-sm text-[#F0D5E4]">
                30-day free trial with Django REST Framework, PostgreSQL, and Gemini AI included.
              </p>
            </div>
            <Link
              to="/register"
              className="relative z-10 inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#C13584] px-5 py-2.5 text-sm font-semibold text-white shadow-glow transition hover:bg-[#833AB4]"
            >
              Create workspace
              <ArrowRight size={16} />
            </Link>
          </TiltSurface>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[#E1306C]/20 bg-[#0B050F]/90 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-xs text-[#C9ADC4] sm:flex-row sm:px-8">
          <span className="font-semibold text-[#FFF7FB]">Metha Insta Automation</span>
          <div className="flex items-center gap-6">
            <a href="#platform" className="transition hover:text-white">Platform</a>
            <a href="#workflow" className="transition hover:text-white">Workflow</a>
            <Link to="/login" className="transition hover:text-white">Sign in</Link>
          </div>
          <span>© 2026 Metha Insta Automation</span>
        </div>
      </footer>
    </div>
  );
}
