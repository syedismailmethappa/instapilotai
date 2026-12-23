import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Inbox,
  MessageSquareText,
  MoreHorizontal,
  RefreshCw,
  TrendingUp,
  Workflow,
} from "lucide-react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import {
  Avatar,
  Badge,
  Button,
  ChartCard,
  Dropdown,
  EmptyState,
  LoadingSkeleton,
  StatCard,
  StatusIndicator,
  cn,
} from "../../components/ui";

const RANGE_OPTIONS = [
  { label: "Last 7 days", days: 7 },
  { label: "Last 30 days", days: 30 },
  { label: "Last 90 days", days: 90 },
] as const;

const MATRIX_ROWS = 10;

function formatRelativeTime(iso?: string | null) {
  if (!iso) return "Recent";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "Recent";
  const diffSec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function getMatrixCellColor(rowFromBottom: number, filledRows: number): string {
  if (rowFromBottom >= filledRows) {
    return "bg-[#F7EBF2] dark:bg-[#24132E]";
  }
  const ratio = filledRows <= 1 ? 1 : rowFromBottom / (filledRows - 1);
  if (ratio > 0.8) return "bg-[#833AB4] dark:bg-[#833AB4]";
  if (ratio > 0.6) return "bg-[#C13584] dark:bg-[#C13584]";
  if (ratio > 0.4) return "bg-[#E1306C] dark:bg-[#E1306C]";
  if (ratio > 0.2) return "bg-[#F77737] dark:bg-[#F77737]";
  return "bg-[#FCAF45] dark:bg-[#FCAF45]";
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [days, setDays] = useState<number>(30);
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);

  const overview = useQuery({
    queryKey: ["analytics-overview"],
    queryFn: async () => (await api.get("/analytics/overview/")).data,
  });

  const usage = useQuery({
    queryKey: ["analytics-usage", days],
    queryFn: async () => (await api.get("/analytics/usage/", { params: { days } })).data,
  });

  const convSummary = useQuery({
    queryKey: ["analytics-conversations"],
    queryFn: async () => (await api.get("/analytics/conversations/")).data,
  });

  const sub = useQuery({
    queryKey: ["subscription"],
    queryFn: async () => (await api.get("/billing/subscription/")).data,
  });

  const stats = overview.data || {};
  const u = usage.data || {};
  const cSum = convSummary.data || {};
  const autoStatus = stats.auto_reply_status;

  const successRatePct = useMemo(() => {
    const ok = Number(u.automation_succeeded ?? 0);
    const fail = Number(u.automation_failed ?? 0);
    const total = ok + fail;
    if (!total) return null;
    return Math.round((ok / total) * 100);
  }, [u.automation_succeeded, u.automation_failed]);

  const matrixSeries = useMemo(
    () => [
      { key: "in", label: "In", fullLabel: "Incoming DMs", value: Number(u.incoming_messages ?? 0) },
      { key: "out", label: "Out", fullLabel: "Outgoing DMs", value: Number(u.outgoing_messages ?? 0) },
      { key: "ai", label: "AI", fullLabel: "AI Calls", value: Number(u.ai_calls ?? 0) },
      { key: "rep", label: "Auto", fullLabel: "AI Auto Replies", value: Number(u.ai_replies ?? 0) },
      { key: "drf", label: "Draft", fullLabel: "Pending Drafts", value: Number(u.ai_suggestions ?? 0) },
      { key: "app", label: "Appr", fullLabel: "Approved Drafts", value: Number(u.approved_suggestions ?? 0) },
      { key: "cmt", label: "Cmt", fullLabel: "Comment Replies", value: Number(u.comment_replied ?? 0) },
      { key: "ok", label: "OK", fullLabel: "Runs Succeeded", value: Number(u.automation_succeeded ?? 0) },
      { key: "err", label: "Fail", fullLabel: "Runs Failed", value: Number(u.automation_failed ?? 0) },
      { key: "hum", label: "Team", fullLabel: "Human Replies", value: Number(cSum.human_replies ?? 0) },
      { key: "opn", label: "Open", fullLabel: "Open Chats", value: Number(cSum.open ?? 0) },
      { key: "res", label: "Done", fullLabel: "Resolved Chats", value: Number(cSum.resolved ?? 0) },
    ],
    [u, cSum],
  );

  const matrixMax = useMemo(() => {
    const peak = Math.max(0, ...matrixSeries.map((d) => d.value));
    if (peak === 0) return 10;
    const magnitude = Math.pow(10, Math.floor(Math.log10(peak)));
    return Math.max(10, Math.ceil(peak / magnitude) * magnitude);
  }, [matrixSeries]);

  const yTicks = useMemo(
    () => [matrixMax, Math.round(matrixMax * 0.75), Math.round(matrixMax * 0.5), Math.round(matrixMax * 0.25), 0],
    [matrixMax],
  );

  const trialDaysLeft = useMemo(() => {
    if (!sub.data?.trial_ends_at) return null;
    return Math.max(0, Math.ceil((new Date(sub.data.trial_ends_at).getTime() - Date.now()) / 86400000));
  }, [sub.data?.trial_ends_at]);

  const activeRangeLabel = RANGE_OPTIONS.find((r) => r.days === days)?.label || `Last ${days} days`;
  const greetingName = user?.display_name?.split(" ")[0] || user?.email?.split("@")[0] || "";
  const recentActivity: any[] = stats.recent_activity || [];
  const totalAiReplies = Number(stats.automated_messages ?? 0);
  const totalConvs = Number(stats.total_conversations ?? 0);
  const totalReceived = Number(stats.incoming_messages ?? 0);
  const recentFailures = Number(autoStatus?.recent_failures ?? 0);

  return (
    <div className="space-y-5">
      {/* Top Action Header (mirrors reference layout) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold tracking-tight text-[#22102B] dark:text-white">
            Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-[#765474] dark:text-[#B492B0]">
            Welcome back{greetingName ? `, ${greetingName}` : ""} — live Instagram &amp; AI automation pulse.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date Range Selector */}
          <Dropdown
            trigger={() => (
              <button
                type="button"
                className="obsidian-card inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-xs font-medium text-[#22102B] transition hover:border-[#E1306C]/50 dark:text-[#F7EBF2] dark:hover:border-white/[0.2]"
              >
                <Clock size={14} className="text-[#E1306C] dark:text-[#FCAF45]" />
                <span>{activeRangeLabel}</span>
              </button>
            )}
          >
            {(close) => (
              <div className="w-40 p-1">
                {RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => {
                      setDays(opt.days);
                      close();
                    }}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition",
                      opt.days === days
                        ? "bg-[#FCEAF4] text-[#833AB4] dark:bg-[#E1306C]/22 dark:text-white"
                        : "text-[#593A5C] hover:bg-[#FBF2F7] dark:text-[#DFC4DB] dark:hover:bg-white/[0.06]",
                    )}
                  >
                    <span>{opt.label}</span>
                    {opt.days === days && <Check size={13} />}
                  </button>
                ))}
              </div>
            )}
          </Dropdown>

          <Button
            variant="secondary"
            size="md"
            className="h-10 rounded-xl px-3"
            aria-label="Refresh dashboard"
            onClick={() => {
              overview.refetch();
              usage.refetch();
              convSummary.refetch();
            }}
          >
            <RefreshCw size={15} className={overview.isFetching || usage.isFetching ? "animate-spin" : ""} />
          </Button>

          {/* Signature Vibrant Violet Gradient Primary CTA */}
          <Button
            variant="primary"
            size="md"
            className="h-10 rounded-xl px-4 text-xs font-semibold"
            onClick={() => navigate("/app/analytics")}
          >
            <TrendingUp size={15} />
            <span>View Reports</span>
          </Button>
        </div>
      </div>

      {overview.isError && (
        <div className="rounded-2xl border border-[#E1306C]/40 bg-orange-50 px-4 py-3 text-sm text-orange-800 dark:bg-[#E1306C]/15 dark:text-[#FFC2D6]">
          Unable to load dashboard metrics from the server.
        </div>
      )}

      {/* Top 4-Card KPI Row with Vivid Lime / Coral Pills */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Conversations"
          value={totalConvs}
          sublabel={`${cSum.open ?? 0} open · ${cSum.resolved ?? 0} resolved`}
          icon={MessageSquareText}
          tone="violet"
          loading={overview.isLoading}
          trendBadge={{
            label: `${cSum.open ?? 0} open`,
            direction: (cSum.open ?? 0) > 0 ? "up" : "neutral",
          }}
        />
        <StatCard
          label="AI Replies Sent"
          value={totalAiReplies}
          sublabel={`${stats.ai_requests ?? 0} total AI requests`}
          icon={Bot}
          tone="success"
          loading={overview.isLoading}
          trendBadge={{
            label: `${u.ai_replies ?? 0} / ${days}d`,
            direction: (u.ai_replies ?? 0) > 0 || totalAiReplies > 0 ? "up" : "neutral",
          }}
        />
        <StatCard
          label="Messages Received"
          value={totalReceived}
          sublabel={`${u.outgoing_messages ?? 0} outgoing in last ${days}d`}
          icon={Inbox}
          tone={recentFailures > 0 ? "error" : "info"}
          loading={overview.isLoading}
          trendBadge={
            recentFailures > 0
              ? { label: `${recentFailures} err`, direction: "down" }
              : { label: `${u.incoming_messages ?? 0} in`, direction: (u.incoming_messages ?? 0) > 0 ? "up" : "neutral" }
          }
        />
        <StatCard
          label="Success Rate"
          value={successRatePct !== null ? `${successRatePct}%` : "—"}
          sublabel={
            successRatePct !== null
              ? `${u.automation_succeeded ?? 0} succeeded · ${u.automation_failed ?? 0} failed`
              : "No automation runs recorded yet"
          }
          icon={Activity}
          tone={successRatePct !== null && successRatePct < 80 ? "error" : "success"}
          loading={usage.isLoading}
          trendBadge={
            successRatePct !== null
              ? {
                  label: `${successRatePct}%`,
                  direction: successRatePct >= 80 ? "up" : "down",
                }
              : undefined
          }
        />
      </div>

      {/* Signature 2-Column Hero Row: Segmented Violet Matrix Chart + Full Electric Violet Recent Activity Card */}
      <div className="grid gap-5 lg:grid-cols-[1.62fr_1fr]">
        {/* Left: Glowing Violet Segmented Matrix Chart */}
        <section className="obsidian-card flex flex-col rounded-[24px] border p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-[#22102B] dark:text-white">
                Usage Trends
              </h2>
              <p className="mt-0.5 text-xs text-[#765474] dark:text-[#B492B0]">
                Live messages, AI drafts, replies, and automation runs ({activeRangeLabel.toLowerCase()})
              </p>
            </div>

            <Dropdown
              trigger={() => (
                <button
                  type="button"
                  aria-label="Chart options"
                  className="grid h-9 w-9 place-items-center rounded-full border border-[#F0DCE8] bg-[#FBF0F6] text-[#593A5C] transition hover:border-[#E1306C]/45 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#EBD4E2] dark:hover:border-white/[0.22]"
                >
                  <MoreHorizontal size={16} />
                </button>
              )}
            >
              {(close) => (
                <div className="w-44 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      navigate("/app/analytics");
                    }}
                    className="w-full rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#22102B] hover:bg-[#FCEAF4] dark:text-white dark:hover:bg-white/[0.07]"
                  >
                    Open full analytics
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      usage.refetch();
                    }}
                    className="w-full rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#593A5C] hover:bg-[#FCEAF4] dark:text-[#DFC4DB] dark:hover:bg-white/[0.07]"
                  >
                    Refresh metrics
                  </button>
                </div>
              )}
            </Dropdown>
          </div>

          {/* Interactive Hover Readout */}
          <div className="mt-4 flex min-h-6 flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3 text-[#765474] dark:text-[#B492B0]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-4 rounded-[3px] bg-gradient-to-r from-[#833AB4] via-[#E1306C] to-[#FCAF45]" />
                <span>Active volume</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[#F7EBF2] dark:bg-[#24132E]" />
                <span>Capacity grid</span>
              </span>
            </div>
            {hoveredCol !== null && matrixSeries[hoveredCol] ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E1306C]/40 bg-[#FCEAF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#833AB4] dark:bg-[#E1306C]/22 dark:text-[#FFF4DC]">
                <span>{matrixSeries[hoveredCol].fullLabel}:</span>
                <span className="font-mono tabular-nums">{matrixSeries[hoveredCol].value.toLocaleString()}</span>
              </span>
            ) : (
              <span className="font-mono text-[11px] tabular-nums text-[#765474] dark:text-[#B492B0]">
                {(u.total_messages ?? 0).toLocaleString()} total messages
              </span>
            )}
          </div>

          {/* Segmented Glowing Matrix Grid */}
          <div className="mt-5 flex flex-1 items-end gap-2 sm:gap-3 pb-1">
            {/* Y-axis ticks */}
            <div className="flex h-[206px] sm:h-[246px] shrink-0 flex-col justify-between pb-6 pr-0.5 sm:pr-1 text-right font-mono text-[10px] sm:text-[11px] tabular-nums text-[#825E80] dark:text-[#8C6A88]">
              {yTicks.map((tick, idx) => (
                <span key={`${tick}-${idx}`}>{tick}</span>
              ))}
            </div>

            {/* 12 Columns x 10 Rows */}
            <div className="grid min-w-0 flex-1 grid-cols-12 gap-1 sm:gap-2">
              {matrixSeries.map((col, colIdx) => {
                const filled =
                  col.value === 0 ? 0 : Math.max(1, Math.min(MATRIX_ROWS, Math.round((col.value / matrixMax) * MATRIX_ROWS)));
                const isHovered = hoveredCol === colIdx;
                return (
                  <button
                    key={col.key}
                    type="button"
                    onMouseEnter={() => setHoveredCol(colIdx)}
                    onMouseLeave={() => setHoveredCol(null)}
                    onFocus={() => setHoveredCol(colIdx)}
                    onBlur={() => setHoveredCol(null)}
                    aria-label={`${col.fullLabel}: ${col.value}`}
                    className="group flex min-w-0 flex-col items-center focus-visible:outline-none"
                  >
                    <div
                      className={cn(
                        "flex w-full flex-col-reverse gap-[3px] sm:gap-[4px] transition-transform duration-150",
                        isHovered && "scale-[1.03]",
                      )}
                    >
                      {Array.from({ length: MATRIX_ROWS }).map((_, rowIdx) => (
                        <motion.span
                          key={rowIdx}
                          initial={{ opacity: 0.45 }}
                          animate={{ opacity: 1 }}
                          transition={{ duration: 0.25, delay: Math.min(0.28, colIdx * 0.015 + rowIdx * 0.01) }}
                          className={cn(
                            "block h-[14px] sm:h-[18px] w-full rounded-[3px] sm:rounded-[4px] transition-all duration-150",
                            getMatrixCellColor(rowIdx, filled),
                            rowIdx < filled && isHovered && "brightness-125 shadow-[0_0_10px_rgba(252,175,69,0.6)]",
                          )}
                        />
                      ))}
                    </div>
                    <span
                      className={cn(
                        "mt-2 truncate text-[8.5px] sm:mt-2.5 sm:text-[11px] font-medium transition-colors",
                        isHovered
                          ? "text-[#C13584] dark:text-[#FFE0A3]"
                          : "text-[#825E80] dark:text-[#B492B0]",
                      )}
                    >
                      {col.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Signature Full-Bleed Electric Violet Gradient "Recent Activity" Card */}
        <section className="violet-hero-card relative flex flex-col overflow-hidden rounded-[24px] p-5 text-white sm:p-6">
          {/* Subtle top-right specular sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-white/15 blur-2xl"
          />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-white">Recent Activity</h2>
              <p className="mt-0.5 text-xs text-white/80">
                Latest automation events, replies &amp; alerts
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/app/automation")}
              aria-label="View all automation logs"
              className="grid h-9 w-9 place-items-center rounded-full border border-white/25 bg-white/15 text-white transition hover:bg-white/25"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>

          <div className="relative z-10 mt-5 flex-1 space-y-2.5">
            {overview.isLoading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse rounded-2xl bg-white/15" />
                ))}
              </div>
            ) : recentActivity.length > 0 ? (
              recentActivity.slice(0, 5).map((item: any) => {
                const isFailed = item.status === "failed" || item.status === "error";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate("/app/automation")}
                    className="flex w-full items-center gap-3 rounded-2xl border border-white/[0.16] bg-white/[0.14] px-3.5 py-2.5 text-left transition hover:bg-white/[0.22]"
                  >
                    <span
                      className={cn(
                        "grid h-9 w-9 shrink-0 place-items-center rounded-full shadow-md",
                        isFailed ? "badge-coral" : "badge-lime",
                      )}
                    >
                      {isFailed ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold capitalize text-white">
                        {String(item.action || "automation_event").replaceAll("_", " ")}
                      </p>
                      <p className="truncate text-[11px] text-white/80">
                        {item.detail || item.status}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.18] px-2.5 py-1 text-[10px] font-semibold tabular-nums text-white">
                      <Clock size={10} />
                      {formatRelativeTime(item.created_at)}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-2xl border border-white/20 bg-white/10 p-6 text-center">
                <span className="badge-lime grid h-11 w-11 place-items-center rounded-full">
                  <Workflow size={20} />
                </span>
                <p className="mt-3 text-sm font-semibold text-white">No activity logged yet</p>
                <p className="mt-1 max-w-[240px] text-xs leading-5 text-white/80">
                  Connect Instagram and send a test DM to watch live automation events stream here.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/app/instagram")}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#833AB4] shadow-md transition hover:bg-[#FFF0F6]"
                >
                  <span>Connect Instagram</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Auto-Reply Pipeline Health + Compact Metrics Strip */}
      <div className="grid gap-4 lg:grid-cols-[1.62fr_1fr]">
        <section className="obsidian-card rounded-[22px] border p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3.5">
              <span
                className={cn(
                  "mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-2xl",
                  autoStatus?.active ? "badge-lime" : "badge-coral",
                )}
              >
                {autoStatus?.active ? <CheckCircle2 size={21} /> : <AlertTriangle size={21} />}
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[#22102B] dark:text-white">
                  {autoStatus?.active
                    ? "Automatic AI replies are live"
                    : autoStatus?.automation_mode === "suggest"
                      ? "Suggest Mode — drafts saved for review"
                      : autoStatus?.automation_mode === "off"
                        ? "Automatic AI replies are paused"
                        : "Automatic AI replies need attention"}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
                  <StatusIndicator
                    label={`Mode: ${String(autoStatus?.automation_mode || "suggest").toUpperCase()}`}
                    tone={autoStatus?.automation_mode === "auto" ? "success" : "violet"}
                  />
                  <StatusIndicator
                    label={`${stats.active_rules ?? 0} active rules`}
                    tone="violet"
                  />
                  <StatusIndicator
                    label={`${stats.active_instagram_accounts ?? 0} IG accounts`}
                    tone={autoStatus?.connected_accounts > 0 ? "success" : "warning"}
                  />
                  <StatusIndicator
                    label={autoStatus?.gemini_configured ? "Gemini ready" : "Missing API key"}
                    tone={autoStatus?.gemini_configured ? "success" : "error"}
                  />
                </div>
                {autoStatus?.blockers?.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-amber-800 dark:text-[#FFD280]">
                    {autoStatus.blockers.map((b: string, i: number) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => navigate("/app/ai")}>
                <Bot size={14} /> AI Assistant
              </Button>
              <Button variant="secondary" size="sm" onClick={() => navigate("/app/instagram")}>
                <Camera size={14} /> Instagram Setup
              </Button>
            </div>
          </div>
        </section>

        <section className="obsidian-card flex flex-col justify-between rounded-[22px] border p-5">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#765474] dark:text-[#B492B0]">
                Subscription &amp; Trial
              </p>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#FCEAF4] text-[#C13584] dark:bg-[#E1306C]/20 dark:text-[#FCAF45]">
                <CreditCard size={15} />
              </span>
            </div>
            <p className="mt-3 text-lg font-semibold text-[#22102B] dark:text-white">
              {sub.data?.plan_name || "30-Day Free Trial"}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <Badge tone={sub.data?.status === "active" ? "success" : "violet"}>
                {sub.data?.status || "trialing"}
              </Badge>
              {trialDaysLeft !== null && sub.data?.status === "trialing" && (
                <span className="text-xs tabular-nums text-[#765474] dark:text-[#B492B0]">
                  {trialDaysLeft} day{trialDaysLeft === 1 ? "" : "s"} remaining
                </span>
              )}
            </div>
          </div>
          <Button
            variant="subtle"
            size="sm"
            className="mt-4 w-full justify-between"
            onClick={() => navigate("/app/billing")}
          >
            <span>Manage subscription</span>
            <ArrowRight size={14} />
          </Button>
        </section>
      </div>

      {/* Recent Conversations */}
      <ChartCard
        title="Recent Conversations"
        subtitle="Latest Instagram direct messages synced to your inbox"
        action={
          <Button variant="secondary" size="sm" onClick={() => navigate("/app/inbox")}>
            <span>Open inbox</span>
            <ArrowRight size={13} />
          </Button>
        }
      >
        {overview.isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : stats.recent_conversations?.length ? (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {stats.recent_conversations.map((c: any) => (
              <button
                key={c.id}
                type="button"
                onClick={() => navigate("/app/inbox")}
                className="flex items-center gap-3 rounded-2xl border border-[#F0DCE8] bg-[#FDF6F9] p-3 text-left transition hover:border-[#E1306C]/45 dark:border-white/[0.06] dark:bg-white/[0.03] dark:hover:border-[#F77737]/45 dark:hover:bg-white/[0.06]"
              >
                <Avatar name={c.customer_display_name} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#22102B] dark:text-white">
                    {c.customer_display_name}
                  </p>
                  <p className="truncate text-xs text-[#765474] dark:text-[#B492B0]">
                    {c.last_message_preview || "No messages yet"}
                  </p>
                </div>
                {c.unread_count > 0 && (
                  <span className="badge-lime shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums">
                    {c.unread_count}
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={MessageSquareText}
            title="No conversations yet"
            description="Connect an Instagram Professional account to receive and sync real customer DMs."
            action={
              <Button size="sm" onClick={() => navigate("/app/instagram")}>
                Connect Instagram
              </Button>
            }
          />
        )}
      </ChartCard>
    </div>
  );
}
