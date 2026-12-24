import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BookOpen,
  Bot,
  Camera,
  ChartNoAxesCombined,
  ChevronRight,
  CreditCard,
  FileCode2,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import api from "../services/api";
import { Avatar, Badge, Dropdown, IconButton, Modal, cn } from "../components/ui";
import { AviatorSoundButton } from "../components/AviatorSoundButton";
import { aviatorAudio } from "../services/aviatorAudio";
import VioletScene3D from "../components/VioletScene3D";

const PRIMARY_DOCK_ITEMS = [
  { label: "Overview", href: "/app", icon: LayoutDashboard, exact: true },
  { label: "Inbox", href: "/app/inbox", icon: MessageSquareText },
  { label: "Automation", href: "/app/automation", icon: Workflow },
  { label: "AI Assistant", href: "/app/ai", icon: Bot },
  { label: "Knowledge Base", href: "/app/knowledge", icon: BookOpen },
  { label: "Instagram", href: "/app/instagram", icon: Camera },
  { label: "Analytics", href: "/app/analytics", icon: ChartNoAxesCombined },
  { label: "Settings", href: "/app/settings", icon: Settings },
] as const;

const NAV_ITEMS = [
  { label: "Overview", href: "/app", icon: LayoutDashboard, exact: true },
  { label: "Inbox", href: "/app/inbox", icon: MessageSquareText },
  { label: "Automation", href: "/app/automation", icon: Workflow },
  { label: "AI Assistant", href: "/app/ai", icon: Bot },
  { label: "Knowledge Base", href: "/app/knowledge", icon: BookOpen },
  { label: "Instagram Accounts", href: "/app/instagram", icon: Camera },
  { label: "Analytics", href: "/app/analytics", icon: ChartNoAxesCombined },
  { label: "Notifications", href: "/app/notifications", icon: Bell },
  { label: "Billing", href: "/app/billing", icon: CreditCard },
  { label: "Settings", href: "/app/settings", icon: Settings },
] as const;

const ROUTE_LABELS: Record<string, string> = {
  "/app": "Dashboard",
  "/app/inbox": "Inbox",
  "/app/automation": "Automation",
  "/app/ai": "AI Assistant",
  "/app/knowledge": "Knowledge Base",
  "/app/instagram": "Instagram Accounts",
  "/app/analytics": "Analytics",
  "/app/notifications": "Notifications",
  "/app/team": "Team",
  "/app/billing": "Billing",
  "/app/invoices": "Invoices",
  "/app/settings": "Settings",
  "/app/admin": "Platform Admin",
  "/app/trial-expired": "Trial Expired",
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem("theme") !== "light");
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");

  const { data: notifData } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await api.get("/notifications/")).data,
    refetchInterval: 20000,
    refetchIntervalInBackground: false,
  });

  const { data: subData } = useQuery({
    queryKey: ["subscription"],
    queryFn: async () => (await api.get("/billing/subscription/")).data,
  });

  const queryClient = useQueryClient();
  const bgSyncingRef = useRef(false);

  const { data: igAccounts } = useQuery({
    queryKey: ["instagram-accounts"],
    queryFn: async () => (await api.get("/instagram/accounts/")).data?.results || [],
    staleTime: 60000,
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    if (aviatorAudio.isEnabled()) {
      aviatorAudio.playFlyby(0.3);
    }
  }, [location.pathname]);

  // Global background DM sync outside /app/inbox so incoming DMs trigger AI auto-reply
  // even when Meta webhooks are delayed or the server just woke from sleep.
  useEffect(() => {
    const connected = (igAccounts || []).filter((a: any) => a.status === "connected");
    if (!connected.length || location.pathname.startsWith("/app/inbox")) return;

    const runQuietSync = async () => {
      if (document.hidden || bgSyncingRef.current) return;
      bgSyncingRef.current = true;
      let createdTotal = 0;
      try {
        for (const acc of connected) {
          try {
            const res = await api.post(`/instagram/accounts/${acc.id}/sync-messages/`);
            createdTotal += Number(res.data?.messages_created ?? 0);
          } catch {
            // Silent background poll; explicit errors stay visible in Inbox / Instagram pages
          }
        }
        if (createdTotal > 0) {
          queryClient.invalidateQueries({ queryKey: ["conversations"] });
          queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
        }
      } finally {
        bgSyncingRef.current = false;
      }
    };

    const timer = window.setInterval(runQuietSync, 45000);
    return () => window.clearInterval(timer);
  }, [igAccounts, location.pathname, queryClient]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const unreadNotifs = notifData?.unread_count ?? 0;
  const recentNotifs = (notifData?.results || []).slice(0, 5);
  const currentLabel = ROUTE_LABELS[location.pathname] || "Workspace";

  const trialDaysLeft = useMemo(() => {
    if (!subData?.trial_ends_at) return null;
    const diff = new Date(subData.trial_ends_at).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }, [subData?.trial_ends_at]);

  const quickResults = useMemo(() => {
    const all = [
      ...NAV_ITEMS.map((item) => ({ label: item.label, href: item.href, icon: item.icon })),
      { label: "Team", href: "/app/team", icon: Users },
      { label: "Invoices", href: "/app/invoices", icon: CreditCard },
    ];
    if (!quickQuery.trim()) return all;
    const q = quickQuery.toLowerCase();
    return all.filter((item) => item.label.toLowerCase().includes(q));
  }, [quickQuery]);

  const isSecondaryRouteActive =
    location.pathname.startsWith("/app/billing") ||
    location.pathname.startsWith("/app/invoices") ||
    location.pathname.startsWith("/app/team") ||
    location.pathname.startsWith("/app/notifications") ||
    location.pathname.startsWith("/app/admin");

  return (
    <div className="dashboard-shell-bg relative min-h-screen w-full max-w-full overflow-x-clip bg-[#FDF6F9] text-[#22102B] dark:bg-[#0B050F] dark:text-[#FFF7FB]">
      {dark && <VioletScene3D variant="ambient" />}

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.button
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-[#08030B]/75"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            />
            <motion.aside
              id="mobile-navigation"
              aria-label="Mobile navigation"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              className="absolute bottom-0 left-0 top-0 flex w-[min(284px,calc(100vw-2rem))] flex-col border-r border-[#F0DCE8] bg-white shadow-elevated dark:border-white/[0.08] dark:bg-[#150B1C]"
            >
              <div className="flex h-16 items-center justify-between border-b border-[#F0DCE8] px-4 dark:border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => {
                    navigate("/app");
                    setMobileOpen(false);
                  }}
                  className="flex min-w-0 items-center gap-2.5 text-left"
                >
                  <img
                    src="/favicon.svg"
                    alt="Metha Insta Automation"
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[#F5C6DE] dark:ring-[#FCAF45]/40"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#22102B] dark:text-white">
                      Metha Insta Automation
                    </p>
                    <p className="truncate text-[11px] text-[#765474] dark:text-[#B492B0]">
                      {user?.active_organization_name || "Workspace"}
                    </p>
                  </div>
                </button>
                <IconButton label="Close menu" size="sm" onClick={() => setMobileOpen(false)}>
                  <X size={18} />
                </IconButton>
              </div>

              <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Mobile menu links">
                {NAV_ITEMS.map(({ label, href, icon: Icon, ...rest }) => {
                  const exact = "exact" in rest && rest.exact;
                  return (
                    <NavLink
                      key={href}
                      to={href}
                      end={Boolean(exact)}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition",
                          isActive
                            ? "btn-violet-gradient text-white"
                            : "text-[#593A5C] hover:bg-[#FCEAF4] hover:text-[#22102B] dark:text-[#DFC4DB] dark:hover:bg-white/[0.06] dark:hover:text-white",
                        )
                      }
                    >
                      <Icon size={17} />
                      <span className="truncate">{label}</span>
                      {label === "Notifications" && unreadNotifs > 0 && (
                        <span className="badge-lime ml-auto rounded-full px-2 py-0.5 font-mono text-[10px] font-bold">
                          {unreadNotifs}
                        </span>
                      )}
                    </NavLink>
                  );
                })}

                <div className="my-3 border-t border-[#F0DCE8] dark:border-white/[0.07]" />

                <NavLink
                  to="/app/team"
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition",
                      isActive
                        ? "btn-violet-gradient text-white"
                        : "text-[#593A5C] hover:bg-[#FCEAF4] dark:text-[#DFC4DB] dark:hover:bg-white/[0.06] dark:hover:text-white",
                    )
                  }
                >
                  <Users size={17} />
                  <span>Team</span>
                </NavLink>

                {user?.is_staff && (
                  <NavLink
                    to="/app/admin"
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition",
                        isActive
                          ? "btn-violet-gradient text-white"
                          : "text-[#593A5C] hover:bg-[#FCEAF4] dark:text-[#DFC4DB] dark:hover:bg-white/[0.06] dark:hover:text-white",
                      )
                    }
                  >
                    <ShieldCheck size={17} />
                    <span>Platform Admin</span>
                  </NavLink>
                )}

                <a
                  href={`${(import.meta.env.VITE_API_ORIGIN || "").replace(/\/+$/, "")}/api/docs/`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-[#593A5C] hover:bg-[#FCEAF4] dark:text-[#DFC4DB] dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  <FileCode2 size={17} />
                  <span>API Reference</span>
                </a>
              </nav>

              {subData && (
                <div className="border-t border-[#F0DCE8] p-3 dark:border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => {
                      navigate("/app/billing");
                      setMobileOpen(false);
                    }}
                    className="obsidian-card w-full rounded-2xl border p-3 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#22102B] dark:text-white">
                        {subData.plan_name || "Free Trial"}
                      </span>
                      <Badge tone={subData.status === "active" ? "success" : "violet"}>
                        {subData.status || "trialing"}
                      </Badge>
                    </div>
                    {trialDaysLeft !== null && subData.status === "trialing" && (
                      <p className="mt-1 text-[11px] tabular-nums text-[#765474] dark:text-[#B492B0]">
                        {trialDaysLeft} day{trialDaysLeft === 1 ? "" : "s"} remaining
                      </p>
                    )}
                  </button>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Centered Floating Workspace Shell */}
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1440px] flex-col px-2.5 pb-10 pt-2.5 sm:px-5 sm:pt-4 lg:px-7">
        {/* Top Floating Header with Centered Icon Dock */}
        <header className="sticky top-2.5 z-30 flex items-center justify-between gap-2 rounded-[20px] border border-[#F0DCE8] bg-white/95 px-2.5 py-2 shadow-sm dark:border-white/[0.08] dark:bg-[#150B1C]/92 dark:shadow-[0_14px_40px_-20px_rgba(0,0,0,0.9)] sm:top-3 sm:gap-3 sm:rounded-[22px] sm:px-4 sm:py-2.5">
          {/* Left: Mobile Menu + Brand Mark */}
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#F0DCE8] bg-[#FBF0F6] text-[#22102B] transition hover:border-[#E1306C]/50 sm:h-10 sm:w-10 lg:hidden dark:border-white/[0.09] dark:bg-white/[0.05] dark:text-white"
            >
              <Menu size={18} />
            </button>

            <button
              type="button"
              onClick={() => navigate("/app")}
              className="group flex min-w-0 items-center gap-2 text-left focus-visible:outline-none sm:gap-2.5"
            >
              <img
                src="/favicon.svg"
                alt="Metha Insta Automation"
                className="h-9 w-9 shrink-0 rounded-full object-cover shadow-[0_6px_18px_-6px_rgba(225,48,108,0.85)] ring-1 ring-[#F5C6DE] transition-transform duration-200 group-hover:scale-105 sm:h-10 sm:w-10 dark:ring-[#FCAF45]/40"
              />
              <div className="hidden min-w-0 xl:block">
                <p className="truncate text-[13px] font-semibold leading-tight text-[#22102B] dark:text-white">
                  Metha Insta Automation
                </p>
                <p className="truncate text-[11px] leading-tight text-[#765474] dark:text-[#B492B0]">
                  {user?.active_organization_name || currentLabel}
                </p>
              </div>
            </button>
          </div>

          {/* Center: Signature Floating Segmented Icon Dock */}
          <nav
            aria-label="Primary navigation"
            className="dock-bar hidden items-center gap-1 rounded-[18px] p-1.5 lg:flex"
          >
            {PRIMARY_DOCK_ITEMS.map(({ label, href, icon: Icon, ...rest }) => {
              const exact = "exact" in rest && rest.exact;
              return (
                <NavLink
                  key={href}
                  to={href}
                  end={Boolean(exact)}
                  title={label}
                  aria-label={label}
                  className={({ isActive }) =>
                    cn(
                      "group/dock relative grid h-10 w-10 place-items-center rounded-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E1306C]/50",
                      isActive
                        ? "text-white"
                        : "text-[#765474] hover:bg-[#FCEAF4] hover:text-[#22102B] dark:text-[#B492B0] dark:hover:bg-white/[0.06] dark:hover:text-white",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="top-dock-active"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="btn-violet-gradient absolute inset-0 rounded-[13px]"
                        />
                      )}
                      <Icon
                        size={18}
                        strokeWidth={isActive ? 2.15 : 1.75}
                        className="relative z-10 transition-transform duration-150 group-hover/dock:scale-105"
                      />
                      <span
                        role="tooltip"
                        className="pointer-events-none absolute left-1/2 top-full z-50 mt-2.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/[0.1] bg-[#190D22] px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-elevated transition duration-150 group-hover/dock:opacity-100"
                      >
                        {label}
                      </span>
                    </>
                  )}
                </NavLink>
              );
            })}

            <div className="mx-0.5 h-5 w-px bg-[#F0DCE8] dark:bg-white/[0.08]" />

            {/* More Workspace Routes Dropdown */}
            <Dropdown
              align="right"
              trigger={() => (
                <button
                  type="button"
                  title="More pages"
                  aria-label="More pages"
                  className={cn(
                    "grid h-10 w-10 place-items-center rounded-[13px] transition",
                    isSecondaryRouteActive
                      ? "btn-violet-gradient text-white"
                      : "text-[#765474] hover:bg-[#FCEAF4] hover:text-[#22102B] dark:text-[#B492B0] dark:hover:bg-white/[0.06] dark:hover:text-white",
                  )}
                >
                  <LayoutGrid size={18} strokeWidth={1.75} />
                </button>
              )}
            >
              {(close) => (
                <div className="w-56 p-1">
                  <p className="px-2.5 py-1.5 text-[11px] font-medium text-[#765474] dark:text-[#B492B0]">
                    More workspace tools
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      navigate("/app/notifications");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#22102B] hover:bg-[#FCEAF4] dark:text-[#F7EBF2] dark:hover:bg-white/[0.07]"
                  >
                    <Bell size={15} className="text-[#E1306C]" />
                    <span>Notifications</span>
                    {unreadNotifs > 0 && (
                      <span className="badge-lime ml-auto rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold">
                        {unreadNotifs}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      navigate("/app/billing");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#22102B] hover:bg-[#FCEAF4] dark:text-[#F7EBF2] dark:hover:bg-white/[0.07]"
                  >
                    <CreditCard size={15} className="text-[#E1306C]" />
                    <span>Billing &amp; trial</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      navigate("/app/invoices");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#22102B] hover:bg-[#FCEAF4] dark:text-[#F7EBF2] dark:hover:bg-white/[0.07]"
                  >
                    <CreditCard size={15} className="text-[#765474] dark:text-[#B492B0]" />
                    <span>Invoices</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      navigate("/app/team");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#22102B] hover:bg-[#FCEAF4] dark:text-[#F7EBF2] dark:hover:bg-white/[0.07]"
                  >
                    <Users size={15} className="text-[#E1306C]" />
                    <span>Team management</span>
                  </button>
                  {user?.is_staff && (
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate("/app/admin");
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#22102B] hover:bg-[#FCEAF4] dark:text-[#F7EBF2] dark:hover:bg-white/[0.07]"
                    >
                      <ShieldCheck size={15} className="text-[#FCAF45]" />
                      <span>Platform Admin</span>
                    </button>
                  )}
                  <div className="my-1 border-t border-[#F0DCE8] dark:border-white/[0.07]" />
                  <a
                    href={`${(import.meta.env.VITE_API_ORIGIN || "").replace(/\/+$/, "")}/api/docs/`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => close()}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#593A5C] hover:bg-[#FCEAF4] dark:text-[#DFC4DB] dark:hover:bg-white/[0.07]"
                  >
                    <FileCode2 size={15} />
                    <span>API Reference</span>
                  </a>
                </div>
              )}
            </Dropdown>
          </nav>

          {/* Right: Circular Utility Controls + Signature Violet Avatar */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Quick search"
              title="Quick jump (Ctrl/⌘ + K)"
              className="grid h-9 w-9 place-items-center rounded-full border border-[#F0DCE8] bg-[#FBF0F6] text-[#593A5C] transition hover:border-[#E1306C]/50 hover:text-[#22102B] sm:h-10 sm:w-10 dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-[#E8D2E5] dark:hover:border-white/[0.2] dark:hover:text-white"
            >
              <Search size={16} />
            </button>

            <AviatorSoundButton className="h-9 w-9 sm:h-10 sm:w-10" />

            <button
              type="button"
              onClick={() => setDark((prev) => !prev)}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              title={dark ? "Switch to light mode" : "Switch to dark mode"}
              className="hidden h-10 w-10 place-items-center rounded-full border border-[#F0DCE8] bg-[#FBF0F6] text-[#593A5C] transition hover:border-[#E1306C]/50 hover:text-[#22102B] sm:grid dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-[#E8D2E5] dark:hover:border-white/[0.2] dark:hover:text-white"
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {/* Notifications */}
            <Dropdown
              trigger={() => (
                <button
                  type="button"
                  aria-label="Notifications"
                  className="relative grid h-9 w-9 place-items-center rounded-full border border-[#F0DCE8] bg-[#FBF0F6] text-[#593A5C] transition hover:border-[#E1306C]/50 hover:text-[#22102B] sm:h-10 sm:w-10 dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-[#E8D2E5] dark:hover:border-white/[0.2] dark:hover:text-white"
                >
                  <Bell size={16} />
                  {unreadNotifs > 0 && (
                    <span className="badge-lime absolute right-1 top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white sm:right-1.5 sm:top-1.5 dark:ring-[#150B1C]" />
                  )}
                </button>
              )}
            >
              {(close) => (
                <div className="w-72 p-1">
                  <div className="flex items-center justify-between px-2.5 py-2">
                    <p className="text-xs font-semibold text-[#22102B] dark:text-white">
                      Notifications
                    </p>
                    {unreadNotifs > 0 && <Badge tone="success">{unreadNotifs} unread</Badge>}
                  </div>
                  <div className="max-h-64 space-y-0.5 overflow-y-auto">
                    {recentNotifs.length ? (
                      recentNotifs.map((n: any) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            close();
                            navigate(n.action_url || "/app/notifications");
                          }}
                          className="w-full rounded-xl px-2.5 py-2 text-left transition hover:bg-[#FCEAF4] dark:hover:bg-white/[0.06]"
                        >
                          <p className="truncate text-xs font-medium text-[#22102B] dark:text-white">
                            {n.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[#765474] dark:text-[#B492B0]">
                            {n.message}
                          </p>
                        </button>
                      ))
                    ) : (
                      <p className="px-2.5 py-6 text-center text-xs text-[#765474] dark:text-[#B492B0]">
                        You are all caught up.
                      </p>
                    )}
                  </div>
                  <div className="mt-1 border-t border-[#F0DCE8] pt-1 dark:border-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate("/app/notifications");
                      }}
                      className="w-full rounded-lg px-2.5 py-1.5 text-center text-xs font-medium text-[#C13584] hover:bg-[#FCEAF4] dark:text-[#FCAF45] dark:hover:bg-[#E1306C]/18"
                    >
                      View all notifications
                    </button>
                  </div>
                </div>
              )}
            </Dropdown>

            {/* Signature Violet Profile Avatar Button */}
            <Dropdown
              trigger={() => (
                <button
                  type="button"
                  aria-label="Account menu"
                  className="btn-violet-gradient grid h-9 w-9 place-items-center rounded-full border border-white/25 transition-transform duration-150 hover:scale-105 sm:h-10 sm:w-10"
                >
                  {user?.avatar_url ? (
                    <Avatar
                      name={user?.display_name || user?.email}
                      src={user?.avatar_url}
                      size="md"
                      className="h-9 w-9 ring-0"
                    />
                  ) : (
                    <User size={18} className="text-white" />
                  )}
                </button>
              )}
            >
              {(close) => (
                <div className="w-60 p-1">
                  <div className="border-b border-[#F0DCE8] px-2.5 py-2.5 dark:border-white/[0.07]">
                    <p className="truncate text-xs font-semibold text-[#22102B] dark:text-white">
                      {user?.display_name || user?.email?.split("@")[0]}
                    </p>
                    <p className="truncate text-[11px] text-[#765474] dark:text-[#B492B0]">
                      {user?.email}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone="violet" className="capitalize">
                        {user?.role || "member"}
                      </Badge>
                      {subData && (
                        <Badge tone={subData.status === "active" ? "success" : "neutral"}>
                          {subData.plan_name || "Trial"}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        setDark((prev) => !prev);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-[#22102B] hover:bg-[#FCEAF4] sm:hidden dark:text-white dark:hover:bg-white/[0.06]"
                    >
                      {dark ? <Sun size={14} /> : <Moon size={14} />}
                      <span>{dark ? "Light mode" : "Dark mode"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate("/app/settings");
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-[#22102B] hover:bg-[#FCEAF4] dark:text-[#F7EBF2] dark:hover:bg-white/[0.06]"
                    >
                      <Settings size={14} /> Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate("/app/team");
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-[#22102B] hover:bg-[#FCEAF4] dark:text-[#F7EBF2] dark:hover:bg-white/[0.06]"
                    >
                      <Users size={14} /> Team management
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate("/app/billing");
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-[#22102B] hover:bg-[#FCEAF4] dark:text-[#F7EBF2] dark:hover:bg-white/[0.06]"
                    >
                      <CreditCard size={14} /> Billing &amp; trial
                    </button>
                  </div>
                  <div className="border-t border-[#F0DCE8] pt-1 dark:border-white/[0.07]">
                    <button
                      type="button"
                      onClick={async () => {
                        close();
                        await logout();
                        navigate("/login");
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#E1306C] hover:bg-orange-50 dark:text-[#FF8AB0] dark:hover:bg-[#E1306C]/15"
                    >
                      <LogOut size={14} /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </Dropdown>
          </div>
        </header>

        {/* Page Content */}
        <main className="mt-5 flex-1 sm:mt-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Quick Jump Modal */}
      <Modal
        open={searchOpen}
        onClose={() => {
          setSearchOpen(false);
          setQuickQuery("");
        }}
        title="Quick navigation"
        description="Jump to any Metha Insta Automation workspace page."
        maxWidth="max-w-lg"
      >
        <input
          autoFocus
          type="search"
          value={quickQuery}
          onChange={(e) => setQuickQuery(e.target.value)}
          placeholder="Type a page name…"
          className="w-full rounded-xl border border-[#F0DCE8] bg-[#FBF2F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#E1306C] focus:ring-2 focus:ring-[#E1306C]/20 dark:border-white/[0.1] dark:bg-[#0E0713] dark:text-white"
        />
        <div className="mt-3 max-h-64 space-y-0.5 overflow-y-auto">
          {quickResults.map(({ label, href, icon: Icon }) => (
            <button
              key={href}
              type="button"
              onClick={() => {
                navigate(href);
                setSearchOpen(false);
                setQuickQuery("");
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#22102B] transition hover:bg-[#FCEAF4] hover:text-[#833AB4] dark:text-[#FFF7FB] dark:hover:bg-[#E1306C]/20"
            >
              <Icon size={16} className="text-[#E1306C]" />
              <span>{label}</span>
              <ChevronRight size={14} className="ml-auto text-[#B492B0]" />
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}
