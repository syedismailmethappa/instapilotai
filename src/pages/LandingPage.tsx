import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bot, Camera, ShieldCheck, Sparkles, Workflow } from "lucide-react";

const LandingScene = lazy(() => import("../components/LandingScene"));

export default function LandingPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f8fafc] text-slate-950">
      <nav className="relative z-20 mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-4 sm:px-8 sm:py-5">
        <Link to="/" className="flex shrink-0 items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-700 text-sm font-bold text-white shadow-lg shadow-brand-500/20">IP</span>
          <span className="text-lg font-bold tracking-tight">InstaPilot AI</span>
        </Link>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            className="rounded-xl border-2 border-brand-200 bg-white px-3 py-2.5 text-xs font-bold text-brand-800 shadow-sm transition hover:border-brand-400 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-300/60 sm:px-4 sm:text-sm"
            to="/login"
          >
            Sign in
          </Link>
          <Link
            className="rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-3 py-2.5 text-xs font-bold text-white shadow-lg shadow-brand-600/25 transition hover:-translate-y-0.5 hover:from-brand-700 hover:to-violet-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-300/60 sm:px-4 sm:text-sm"
            to="/register"
          >
            Sign up
          </Link>
        </div>
      </nav>

      <section className="relative mx-auto grid max-w-7xl items-center gap-8 px-5 pb-16 pt-12 sm:px-8 sm:pt-16 lg:min-h-[650px] lg:grid-cols-[0.94fr_1.06fr] lg:gap-4 lg:pb-20">
        <div className="relative z-10 max-w-2xl py-8 lg:py-0">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-4 py-2 text-sm font-semibold text-emerald-900 shadow-sm"><Sparkles size={15}/>AI-powered Instagram customer support</div>
          <h1 className="mt-7 max-w-[12ch] font-serif text-5xl font-bold leading-[1.04] text-slate-950 sm:text-6xl lg:text-7xl">Make every DM feel <span className="text-emerald-700">personal.</span></h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">A calmer way to handle Instagram conversations: one shared inbox, helpful AI replies, and automations your team controls.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row"><Link className="group inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-6 py-3.5 font-semibold text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5 hover:bg-emerald-900" to="/register">Start your 30-day trial <ArrowRight size={18} className="transition group-hover:translate-x-1"/></Link></div>
          <p className="mt-4 text-xs font-medium text-slate-500">No credit card required · Setup in minutes</p>
        </div>

        <div className="relative mx-auto h-[430px] w-full max-w-[570px] sm:h-[530px] lg:h-[590px]">
          <div className="absolute inset-0"><Suspense fallback={null}><LandingScene/></Suspense></div>
          <figure className="hero-photo-card hero-photo-card-left absolute left-0 top-[12%] z-10 w-[112px] overflow-hidden rounded-lg border border-white bg-white p-1.5 shadow-xl sm:w-[150px]">
            <img className="h-[135px] w-full rounded-md object-cover sm:h-[180px]" src="https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=500&q=85" alt="Fashion creator portrait" />
            <figcaption className="px-1 pb-1 pt-2 text-xs font-semibold text-slate-700">A personal touch</figcaption>
          </figure>
          <figure className="hero-photo-card hero-photo-card-right absolute right-0 top-[15%] z-10 w-[112px] overflow-hidden rounded-lg border border-white bg-white p-1.5 shadow-xl sm:w-[150px]">
            <img className="h-[135px] w-full rounded-md object-cover sm:h-[180px]" src="https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=500&q=85" alt="Minimal watch product on display" />
            <figcaption className="px-1 pb-1 pt-2 text-xs font-semibold text-slate-700">Product questions</figcaption>
          </figure>
          <figure className="hero-photo-card hero-photo-card-bottom absolute bottom-[5%] left-[12%] z-10 hidden w-[138px] overflow-hidden rounded-lg border border-white bg-white p-1.5 shadow-xl sm:block">
            <img className="h-[118px] w-full rounded-md object-cover" src="https://images.unsplash.com/photo-1556228578-0d85b1a4d571?auto=format&fit=crop&w=500&q=85" alt="Skincare products arranged on a counter" />
            <figcaption className="px-1 pb-1 pt-2 text-xs font-semibold text-slate-700">More time for customers</figcaption>
          </figure>
          <div className="absolute bottom-[10%] right-[4%] z-10 flex items-center gap-2 rounded-lg border border-emerald-100 bg-white px-3 py-2 text-xs font-semibold text-emerald-900 shadow-lg sm:bottom-[12%] sm:right-[10%]"><span className="h-2 w-2 rounded-full bg-emerald-500"/>Reply ready to review</div>
        </div>
      </section>

      <section className="bg-white px-5 py-20 sm:px-8"><div className="mx-auto max-w-7xl"><div className="mx-auto max-w-2xl text-center"><p className="text-sm font-bold uppercase tracking-[.18em] text-brand-600">One intelligent workspace</p><h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Everything you need to grow conversations</h2></div><div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">{[
        [Camera,"Instagram inbox","Every DM organized in one fast, reliable inbox."],
        [Bot,"AI assistant","Business-aware replies with safety and human control."],
        [Workflow,"Smart automation","Trigger welcome messages, FAQs, and workflows."],
        [ShieldCheck,"Built for trust","Tenant isolation, audit trails, and secure integrations."],
      ].map(([Icon,title,copy]: any)=><article key={title} className="rounded-2xl border border-slate-200 p-6 transition hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-200/50"><div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon size={21}/></div><h3 className="mt-5 font-bold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{copy}</p></article>)}</div></div></section>

      <section className="px-5 py-16 sm:px-8"><div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 rounded-3xl bg-slate-950 px-7 py-10 text-white md:flex-row sm:px-10"><div><p className="text-sm font-semibold text-brand-300">Ready to automate your Instagram support?</p><h2 className="mt-2 text-2xl font-bold sm:text-3xl">Start your 30-day free trial today.</h2></div><Link className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-slate-950" to="/register">Create workspace <ArrowRight size={17}/></Link></div></section>
    </main>
  );
}
