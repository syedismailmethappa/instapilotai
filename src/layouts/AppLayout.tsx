import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  BookOpen,
  Bot,
  Camera,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileCode2,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import api from "../services/api";
import { Avatar, Badge, Dropdown, IconButton, Modal, Tooltip, cn } from "../components/ui";
import VioletScene3D from "../components/VioletScene3D";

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
  "/app": "Overview",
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
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("sidebar-collapsed") === "true");
  const [dark, setDark] = useState(() => localStorage.getItem("theme") !== "light");
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");

  const { data: notifData } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await api.get("/notifications/")).data,
  });

  const { data: subData } = useQuery({
    queryKey: ["subscription"],
    queryFn: async () => (await api.get("/billing/subscription/")).data,
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    localStorage.setItem("sidebar-collapsed", String(collapsed));
  }, [collapsed]);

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

  const renderSidebarContent = (isMobile = false) => {
    const isNarrow = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-white dark:bg-[#0B0719]/92">
        {/* Brand & Workspace Header */}
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-[#E9E8F1] dark:border-[#2C1F54]",
            isNarrow ? "justify-center px-2" : "justify-between px-4",
          )}
        >
          <button
            type="button"
            onClick={() => navigate("/app")}
            className="flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-none"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#6246EA] to-[#4F35CC] text-xs font-bold text-white shadow-sm shadow-[#6246EA]/30">
              MP
            </span>
            {!isNarrow && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-[#17152C] dark:text-[#F6F3FF]">
                  MethaPilot AI
                </p>
                <p className="truncate text-[11px] text-[#8A7EB0] dark:text-[#A99EC9]">
                  {user?.active_organization_name || "Workspace"}
                </p>
              </div>
            )}
          </button>
          {isMobile ? (
            <IconButton label="Close menu" size="sm" onClick={() => setMobileOpen(false)}>
              <X size={18} />
            </IconButton>
          ) : (
            !isNarrow && (
              <IconButton
                label="Collapse sidebar"
                size="sm"
                onClick={() => setCollapsed(true)}
              >
                <PanelLeftClose size={16} />
              </IconButton>
            )
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-4" aria-label="Sidebar navigation">
          {!isNarrow && (
            <p className="mb-2 px-2.5 text-[11px] font-medium text-[#8A7EB0] dark:text-[#A99EC9]">
              Platform
            </p>
          )}
          {NAV_ITEMS.map(({ label, href, icon: Icon, ...rest }) => {
            const exact = "exact" in rest && rest.exact;
            const link = (
              <NavLink
                key={href}
                to={href}
                end={Boolean(exact)}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "group relative flex items-center rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap",
                    isNarrow ? "h-10 w-10 justify-center mx-auto" : "gap-2.5 px-2.5 py-2",
                    isActive
                      ? "text-[#4F35CC] dark:text-[#C4B8FD]"
                      : "text-[#5C5970] hover:bg-[#F7F7FB] hover:text-[#17152C] dark:text-[#A99EC9] dark:hover:bg-[#191136] dark:hover:text-[#F6F3FF]",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId={isMobile ? "mobile-nav-active" : "desktop-nav-active"}
                        transition={{ type: "spring", stiffness: 460, damping: 36 }}
                        className="absolute inset-0 rounded-lg bg-[#F3F1FE] dark:bg-[#6246EA]/20"
                      />
                    )}
                    <Icon
                      size={17}
                      strokeWidth={isActive ? 2.1 : 1.75}
                      className={cn(
                        "relative z-10 shrink-0 transition-transform duration-150 group-hover:scale-105",
                        isActive ? "text-[#6246EA] dark:text-[#9B8AFB]" : "",
                      )}
                    />
                    {!isNarrow && <span className="relative z-10 truncate">{label}</span>}
                    {!isNarrow && label === "Notifications" && unreadNotifs > 0 && (
                      <span className="relative z-10 ml-auto rounded-md bg-[#6246EA] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-white">
                        {unreadNotifs}
                      </span>
                    )}
                    {isNarrow && label === "Notifications" && unreadNotifs > 0 && (
                      <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#6246EA]" />
                    )}
                  </>
                )}
              </NavLink>
            );
            return isNarrow ? (
              <div key={href} className="flex justify-center">
                <Tooltip label={label}>{link}</Tooltip>
              </div>
            ) : (
              link
            );
          })}

          <div className="my-3 border-t border-[#E9E8F1] dark:border-[#2C1F54]" />

          {user?.is_staff && (
            <NavLink
              to="/app/admin"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap",
                  isNarrow ? "h-10 w-10 justify-center mx-auto" : "gap-2.5 px-2.5 py-2",
                  isActive
                    ? "bg-[#F3F1FE] text-[#4F35CC] dark:bg-[#6246EA]/20 dark:text-[#C4B8FD]"
                    : "text-[#5C5970] hover:bg-[#F7F7FB] hover:text-[#17152C] dark:text-[#A99EC9] dark:hover:bg-[#191136]",
                )
              }
            >
              <ShieldCheck size={17} strokeWidth={1.75} className="shrink-0" />
              {!isNarrow && <span>Platform Admin</span>}
            </NavLink>
          )}

          <a
            href={`${(import.meta.env.VITE_API_ORIGIN || "").replace(/\/+$/, "")}/api/docs/`}
            target="_blank"
            rel="noreferrer"
            className={cn(
              "flex items-center rounded-lg text-[13px] font-medium text-[#5C5970] transition-colors hover:bg-[#F7F7FB] hover:text-[#17152C] whitespace-nowrap dark:text-[#A99EC9] dark:hover:bg-[#191136] dark:hover:text-[#F6F3FF]",
              isNarrow ? "h-10 w-10 justify-center mx-auto" : "gap-2.5 px-2.5 py-2",
            )}
          >
            <FileCode2 size={17} strokeWidth={1.75} className="shrink-0" />
            {!isNarrow && <span>API Reference</span>}
          </a>
        </nav>

        {/* Bottom Subscription Card & Expand */}
        <div className="shrink-0 border-t border-[#E9E8F1] p-3 dark:border-[#2C1F54]">
          {!isNarrow && subData && (
            <button
              type="button"
              onClick={() => navigate("/app/billing")}
              className="mb-2.5 w-full rounded-xl border border-[#E9E8F1] bg-[#F7F7FB] p-3 text-left transition hover:border-[#D4CCFB] dark:border-[#2C1F54] dark:bg-[#191136] dark:hover:border-[#6246EA]/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                  {subData.plan_name || "Free Trial"}
                </span>
                <Badge tone={subData.status === "active" ? "success" : subData.status === "trialing" ? "violet" : "warning"}>
                  {subData.status || "trialing"}
                </Badge>
              </div>
              {trialDaysLeft !== null && subData.status === "trialing" && (
                <p className="mt-1.5 text-[11px] tabular-nums text-[#8A7EB0] dark:text-[#A99EC9]">
                  {trialDaysLeft} day{trialDaysLeft === 1 ? "" : "s"} remaining
                </p>
              )}
            </button>
          )}

          {isNarrow && (
            <div className="flex justify-center">
              <IconButton label="Expand sidebar" size="sm" onClick={() => setCollapsed(false)}>
                <PanelLeftOpen size={16} />
              </IconButton>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="relative min-h-screen bg-[#F4F1FC] text-[#17152C] dark:bg-[#06040D] dark:text-[#F6F3FF]">
      {dark && <VioletScene3D variant="ambient" />}
      {/* Desktop Collapsible Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 72 : 256 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="fixed bottom-0 left-0 top-0 z-40 hidden border-r border-[#E9E8F1] lg:block dark:border-[#7C5CFF]/20"
      >
        {renderSidebarContent(false)}
      </motion.aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.button
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-[#05030B]/75"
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
              className="absolute bottom-0 left-0 top-0 w-[min(276px,calc(100vw-2rem))] border-r border-[#E9E8F1] shadow-elevated dark:border-[#2C1F54]"
            >
              {renderSidebarContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div
        className={cn(
          "relative z-10 flex min-h-screen min-w-0 flex-col transition-[padding] duration-200 ease-out",
          collapsed ? "lg:pl-[72px]" : "lg:pl-[256px]",
        )}
      >
        {/* Top Header */}
        <header className="glass-panel sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-[#E9E8F1] px-4 dark:border-[#7C5CFF]/20 sm:px-6">
          <IconButton
            label="Open menu"
            variant="secondary"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={18} />
          </IconButton>

          {/* Breadcrumb */}
          <div className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex">
            <span className="truncate text-[#8A7EB0] dark:text-[#A99EC9]">
              {user?.active_organization_name || "Workspace"}
            </span>
            <ChevronRight size={14} className="shrink-0 text-[#B9B5CE] dark:text-[#5B5873]" />
            <span className="truncate font-medium text-[#17152C] dark:text-[#F6F3FF]">
              {currentLabel}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden h-9 w-56 items-center justify-between rounded-lg border border-[#E9E8F1] bg-[#F7F7FB] px-3 text-xs text-[#8A7EB0] transition hover:border-[#D4CCFB] md:flex dark:border-[#2C1F54] dark:bg-[#06040D] dark:text-[#A99EC9] dark:hover:border-[#6246EA]/40"
            >
              <span className="flex items-center gap-2">
                <Search size={14} />
                <span>Jump to page…</span>
              </span>
              <kbd className="rounded border border-[#E9E8F1] bg-white px-1.5 py-0.5 font-mono text-[10px] dark:border-[#2C1F54] dark:bg-[#110B24]">
                ⌘K
              </kbd>
            </button>

            <IconButton
              label="Search"
              className="md:hidden"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={17} />
            </IconButton>

            {/* Theme Switcher */}
            <IconButton
              label={dark ? "Switch to light mode" : "Switch to dark mode"}
              onClick={() => setDark((prev) => !prev)}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </IconButton>

            {/* Notification Center Dropdown */}
            <Dropdown
              trigger={() => (
                <button
                  type="button"
                  aria-label="Notifications"
                  className="relative grid h-9 w-9 place-items-center rounded-lg text-[#8A7EB0] transition hover:bg-[#F7F7FB] hover:text-[#17152C] dark:text-[#A99EC9] dark:hover:bg-[#191136] dark:hover:text-[#F6F3FF]"
                >
                  <Bell size={17} />
                  {unreadNotifs > 0 && (
                    <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#7C5CFF]" />
                  )}
                </button>
              )}
            >
              {(close) => (
                <div className="w-72 p-1">
                  <div className="flex items-center justify-between px-2.5 py-2">
                    <p className="text-xs font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                      Notifications
                    </p>
                    {unreadNotifs > 0 && <Badge tone="violet">{unreadNotifs} unread</Badge>}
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
                          className="w-full rounded-lg px-2.5 py-2 text-left transition hover:bg-[#F7F7FB] dark:hover:bg-[#191136]"
                        >
                          <p className="truncate text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                            {n.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[#8A7EB0] dark:text-[#A99EC9]">
                            {n.message}
                          </p>
                        </button>
                      ))
                    ) : (
                      <p className="px-2.5 py-6 text-center text-xs text-[#8A7EB0] dark:text-[#A99EC9]">
                        You are all caught up.
                      </p>
                    )}
                  </div>
                  <div className="mt-1 border-t border-[#E9E8F1] pt-1 dark:border-[#2C1F54]">
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate("/app/notifications");
                      }}
                      className="w-full rounded-lg px-2.5 py-1.5 text-center text-xs font-medium text-[#6246EA] hover:bg-[#F3F1FE] dark:text-[#9B8AFB] dark:hover:bg-[#6246EA]/15"
                    >
                      View all notifications
                    </button>
                  </div>
                </div>
              )}
            </Dropdown>

            {/* User Profile Menu */}
            <Dropdown
              trigger={() => (
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-lg p-1 pr-2 transition hover:bg-[#F7F7FB] dark:hover:bg-[#191136]"
                >
                  <Avatar name={user?.display_name || user?.email} src={user?.avatar_url} size="sm" />
                  <span className="hidden max-w-[120px] truncate text-xs font-medium text-[#17152C] sm:block dark:text-[#F6F3FF]">
                    {user?.display_name || user?.email?.split("@")[0]}
                  </span>
                  <ChevronDown size={13} className="hidden text-[#8A7EB0] sm:block" />
                </button>
              )}
            >
              {(close) => (
                <div className="w-56 p-1">
                  <div className="border-b border-[#E9E8F1] px-2.5 py-2 dark:border-[#2C1F54]">
                    <p className="truncate text-xs font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                      {user?.display_name || user?.email?.split("@")[0]}
                    </p>
                    <p className="truncate text-[11px] text-[#8A7EB0] dark:text-[#A99EC9]">{user?.email}</p>
                    <p className="mt-1 text-[10px] font-medium capitalize text-[#6246EA] dark:text-[#9B8AFB]">
                      {user?.role || "member"} · {user?.active_organization_name || "Workspace"}
                    </p>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate("/app/settings");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#17152C] hover:bg-[#F7F7FB] dark:text-[#F6F3FF] dark:hover:bg-[#191136]"
                    >
                      <Settings size={14} /> Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate("/app/team");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#17152C] hover:bg-[#F7F7FB] dark:text-[#F6F3FF] dark:hover:bg-[#191136]"
                    >
                      <Users size={14} /> Team management
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate("/app/billing");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#17152C] hover:bg-[#F7F7FB] dark:text-[#F6F3FF] dark:hover:bg-[#191136]"
                    >
                      <CreditCard size={14} /> Billing &amp; trial
                    </button>
                  </div>
                  <div className="border-t border-[#E9E8F1] pt-1 dark:border-[#2C1F54]">
                    <button
                      type="button"
                      onClick={async () => {
                        close();
                        await logout();
                        navigate("/login");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                    >
                      <LogOut size={14} /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </Dropdown>
          </div>
        </header>

        {/* Page Content with Transition */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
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
        description="Jump to any MethaPilot AI workspace page."
        maxWidth="max-w-lg"
      >
        <input
          autoFocus
          type="search"
          value={quickQuery}
          onChange={(e) => setQuickQuery(e.target.value)}
          placeholder="Type a page name…"
          className="w-full rounded-lg border border-[#E9E8F1] bg-[#F7F7FB] px-3.5 py-2.5 text-sm outline-none focus:border-[#6246EA] focus:ring-2 focus:ring-[#6246EA]/20 dark:border-[#2C1F54] dark:bg-[#06040D]"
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
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[#17152C] transition hover:bg-[#F3F1FE] hover:text-[#4F35CC] dark:text-[#F6F3FF] dark:hover:bg-[#6246EA]/20"
            >
              <Icon size={16} className="text-[#8A7EB0] dark:text-[#A99EC9]" />
              <span>{label}</span>
              <ChevronRight size={14} className="ml-auto text-[#B9B5CE]" />
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}
