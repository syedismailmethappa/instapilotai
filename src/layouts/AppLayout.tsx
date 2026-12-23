import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import api from "../services/api";
import {
  LayoutDashboard,
  MessageSquareText,
  Camera,
  Sparkles,
  Workflow,
  Library,
  ChartNoAxesCombined,
  Users,
  CreditCard,
  Settings,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  ChevronRight,
  Bell,
  FileCode2,
} from "lucide-react";

const links = [
  ["Dashboard", "/app", LayoutDashboard],
  ["Inbox", "/app/inbox", MessageSquareText],
  ["Instagram", "/app/instagram", Camera],
  ["AI Assistant", "/app/ai", Sparkles],
  ["Automation", "/app/automation", Workflow],
  ["Knowledge", "/app/knowledge", Library],
  ["Analytics", "/app/analytics", ChartNoAxesCombined],
  ["Notifications", "/app/notifications", Bell],
  ["Team", "/app/team", Users],
  ["Billing", "/app/billing", CreditCard],
  ["Settings", "/app/settings", Settings],
] as const;

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");

  const { data: notifData } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await api.get("/notifications/")).data,
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileOpen]);

  const unreadNotifs = notifData?.unread_count ?? 0;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-20 items-center border-b border-slate-200/70 px-5 dark:border-slate-800">
        <button
          onClick={() => navigate("/app")}
          className="brand-lockup flex items-center gap-3"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-700 text-sm font-bold text-white shadow-lg shadow-brand-500/20">
            IP
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-950 dark:text-white">
            InstaPilot AI
          </span>
        </button>
        <button
          className="ml-auto lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        >
          <X size={20} />
        </button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">
          Workspace
        </p>
        {links.map(([label, href, Icon]) => (
          <NavLink
            key={href}
            to={href}
            end={href === "/app"}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "bg-brand-600 text-white shadow-sm shadow-brand-600/20"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              }`
            }
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{label}</span>
            {label === "Notifications" && unreadNotifs > 0 && (
              <span className="ml-auto rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                {unreadNotifs}
              </span>
            )}
          </NavLink>
        ))}
        <a
          href={`${(import.meta.env.VITE_API_ORIGIN || "").replace(/\/+$/, "")}/api/docs/`}
          target="_blank"
          rel="noreferrer"
          className="mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <FileCode2 size={18} strokeWidth={1.8} />
          <span>API Docs (Swagger)</span>
        </a>
        {user?.is_staff ? (
          <NavLink
            to="/app/admin"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                isActive
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-400"
              }`
            }
          >
            <ShieldCheck size={18} />
            Platform admin
          </NavLink>
        ) : null}
      </nav>
      <div className="border-t border-slate-200/70 p-3 dark:border-slate-800">
        <button
          onClick={() => setDark((value) => !value)}
          className="mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          {dark ? <Sun size={18} /> : <Moon size={18} />}
          {dark ? "Light mode" : "Dark mode"}
        </button>
        <button
          onClick={async () => {
            await logout();
            navigate("/login");
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/30"
        >
          <LogOut size={18} />
          Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden h-screen border-r border-slate-200/80 bg-white lg:fixed lg:left-0 lg:top-0 lg:block lg:w-[248px] dark:border-slate-800 dark:bg-slate-900">
        {sidebar}
      </aside>
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Close overlay"
          />
          <aside
            id="mobile-navigation"
            aria-label="Mobile navigation"
            className="absolute bottom-0 left-0 top-0 w-[min(280px,calc(100vw-1rem))] overflow-y-auto bg-white shadow-2xl dark:bg-slate-900"
          >
            {sidebar}
          </aside>
        </div>
      ) : null}
      <div className="min-w-0 lg:col-start-2">
        <header className="glass sticky top-0 z-30 flex h-16 items-center border-b border-slate-200/70 bg-white/85 px-4 dark:border-slate-800 dark:bg-slate-950/85 sm:px-6">
          <button
            className="mr-3 grid h-10 w-10 place-items-center rounded-xl border border-slate-200 lg:hidden dark:border-slate-800"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>
          <div className="hidden items-center gap-2 text-sm text-slate-400 sm:flex">
            <span>{user?.active_organization_name || "Workspace"}</span>
            <ChevronRight size={14} />
            <span className="font-medium capitalize text-slate-700 dark:text-slate-300">
              {user?.role || "member"}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button
              onClick={() => navigate("/app/notifications")}
              className="relative grid h-9 w-9 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300"
              aria-label="Notifications"
            >
              <Bell size={17} />
              {unreadNotifs > 0 && (
                <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                  {unreadNotifs}
                </span>
              )}
            </button>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {user?.display_name || user?.email?.split("@")[0]}
              </p>
              <p className="text-xs text-slate-400">{user?.email}</p>
            </div>
            <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-violet-700 text-sm font-bold text-white">
              {(user?.display_name || user?.email || "U").charAt(0).toUpperCase()}
            </div>
          </div>
        </header>
        <main className="p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
