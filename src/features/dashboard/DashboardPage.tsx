import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Camera,
  CheckCircle2,
  CreditCard,
  Inbox,
  MessageSquareText,
  RefreshCw,
  Workflow,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import {
  Avatar,
  Badge,
  Button,
  ChartCard,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  StatCard,
  StatusIndicator,
} from "../../components/ui";

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const overview = useQuery({
    queryKey: ["analytics-overview"],
    queryFn: async () => (await api.get("/analytics/overview/")).data,
  });

  const usage = useQuery({
    queryKey: ["analytics-usage", 30],
    queryFn: async () => (await api.get("/analytics/usage/", { params: { days: 30 } })).data,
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

  const successRate = useMemo(() => {
    const ok = Number(u.automation_succeeded ?? 0);
    const fail = Number(u.automation_failed ?? 0);
    const total = ok + fail;
    if (!total) return null;
    return `${Math.round((ok / total) * 100)}%`;
  }, [u.automation_succeeded, u.automation_failed]);

  const activityChart = [
    { name: "Incoming", count: u.incoming_messages ?? 0, color: "#6246EA" },
    { name: "Outgoing", count: u.outgoing_messages ?? 0, color: "#9B8AFB" },
    { name: "AI Drafts", count: u.ai_suggestions ?? 0, color: "#F59E0B" },
    { name: "AI Replies", count: u.ai_replies ?? 0, color: "#10B981" },
    { name: "Comments", count: u.comment_replied ?? 0, color: "#0EA5E9" },
  ];

  const aiVsHumanData = [
    { name: "AI Replies", value: (u.ai_replies ?? 0) + (u.approved_suggestions ?? 0), color: "#6246EA" },
    { name: "Human Replies", value: cSum.human_replies ?? 0, color: "#10B981" },
  ];
  const hasResponseSplit = aiVsHumanData.some((d) => d.value > 0);

  const trialDaysLeft = useMemo(() => {
    if (!sub.data?.trial_ends_at) return null;
    return Math.max(0, Math.ceil((new Date(sub.data.trial_ends_at).getTime() - Date.now()) / 86400000));
  }, [sub.data?.trial_ends_at]);

  const greetingName = user?.display_name?.split(" ")[0] || user?.email?.split("@")[0] || "";

  return (
    <div className="mx-auto max-w-[1320px] space-y-6">
      <PageHeader
        title={`Good morning${greetingName ? `, ${greetingName}` : ""} — welcome back.`}
        description="Here is what's happening with your Instagram automation."
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              overview.refetch();
              usage.refetch();
              convSummary.refetch();
            }}
          >
            <RefreshCw size={14} className={overview.isFetching ? "animate-spin" : ""} />
            Refresh
          </Button>
        }
      />

      {overview.isError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          Unable to load dashboard metrics from the server.
        </div>
      )}

      {/* KPI Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Total conversations"
          value={stats.total_conversations ?? 0}
          sublabel={`${cSum.open ?? 0} open · ${cSum.resolved ?? 0} resolved`}
          icon={MessageSquareText}
          tone="violet"
          loading={overview.isLoading}
        />
        <StatCard
          label="AI replies sent"
          value={stats.automated_messages ?? 0}
          sublabel={`${stats.ai_requests ?? 0} total AI requests`}
          icon={Bot}
          tone="success"
          loading={overview.isLoading}
        />
        <StatCard
          label="Messages received"
          value={stats.incoming_messages ?? 0}
          sublabel={`${u.outgoing_messages ?? 0} outgoing in last 30d`}
          icon={Inbox}
          tone="info"
          loading={overview.isLoading}
        />
        <StatCard
          label="Automation success rate"
          value={successRate ?? "—"}
          sublabel={
            successRate
              ? `${u.automation_succeeded ?? 0} succeeded · ${u.automation_failed ?? 0} failed (30d)`
              : "No automation runs recorded yet"
          }
          icon={Activity}
          tone={autoStatus?.recent_failures > 0 ? "warning" : "violet"}
          loading={usage.isLoading}
        />
        <StatCard
          label="Active rules"
          value={stats.active_rules ?? 0}
          sublabel={`${autoStatus?.active_dm_rules ?? 0} DM rules enabled`}
          icon={Workflow}
          tone="warning"
          loading={overview.isLoading}
        />
        <StatCard
          label="Active Instagram accounts"
          value={stats.active_instagram_accounts ?? 0}
          sublabel={
            autoStatus?.webhook_subscribed_accounts > 0
              ? `${autoStatus.webhook_subscribed_accounts} webhook subscribed`
              : "Webhook subscription pending"
          }
          icon={Camera}
          tone="neutral"
          loading={overview.isLoading}
        />
      </div>

      {/* Automatic AI Replies Health & Subscription Strip */}
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="rounded-xl border border-[#E9E8F1] bg-white p-5 shadow-card dark:border-[#2C1F54] dark:bg-[#110B24]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <span
                className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                  autoStatus?.active
                    ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
                    : "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400"
                }`}
              >
                {autoStatus?.active ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                  {autoStatus?.active
                    ? "Automatic AI replies are active"
                    : autoStatus?.automation_mode === "suggest"
                      ? "Suggest Mode — drafts saved for review"
                      : autoStatus?.automation_mode === "off"
                        ? "Automatic AI replies are disabled"
                        : "Automatic AI replies need attention"}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
                  <StatusIndicator
                    label={`Mode: ${String(autoStatus?.automation_mode || "suggest").toUpperCase()}`}
                    tone={autoStatus?.automation_mode === "auto" ? "success" : "violet"}
                  />
                  <StatusIndicator
                    label={autoStatus?.connected_accounts > 0 ? "Instagram connected" : "Instagram missing"}
                    tone={autoStatus?.connected_accounts > 0 ? "success" : "warning"}
                  />
                  <StatusIndicator
                    label={autoStatus?.webhook_subscribed_accounts > 0 ? "Webhooks active" : "Webhooks inactive"}
                    tone={autoStatus?.webhook_subscribed_accounts > 0 ? "success" : "warning"}
                  />
                  <StatusIndicator
                    label={autoStatus?.gemini_configured ? "Gemini ready" : "Missing API key"}
                    tone={autoStatus?.gemini_configured ? "success" : "error"}
                  />
                </div>
                {autoStatus?.blockers?.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-amber-800 dark:text-amber-300">
                    {autoStatus.blockers.map((b: string, i: number) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => navigate("/app/ai")}>
                AI Assistant
              </Button>
              <Button variant="secondary" size="sm" onClick={() => navigate("/app/instagram")}>
                Instagram Setup
              </Button>
            </div>
          </div>

          {autoStatus?.recent_failures_detail?.length > 0 && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              <p className="font-semibold">Recent automation errors (last 24h)</p>
              <ul className="mt-1.5 space-y-1">
                {autoStatus.recent_failures_detail.map((f: any) => (
                  <li key={f.id} className="truncate">
                    <span className="font-semibold capitalize">{String(f.action).replaceAll("_", " ")}:</span>{" "}
                    {f.detail}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-[#E9E8F1] bg-white p-5 shadow-card dark:border-[#2C1F54] dark:bg-[#110B24]">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#8A7EB0] dark:text-[#A99EC9]">
                Subscription &amp; trial
              </p>
              <CreditCard size={16} className="text-[#6246EA] dark:text-[#9B8AFB]" />
            </div>
            <p className="mt-3 text-lg font-semibold text-[#17152C] dark:text-[#F6F3FF]">
              {sub.data?.plan_name || "30-Day Free Trial"}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <Badge tone={sub.data?.status === "active" ? "success" : "violet"}>
                {sub.data?.status || "trialing"}
              </Badge>
              {trialDaysLeft !== null && sub.data?.status === "trialing" && (
                <span className="text-xs tabular-nums text-[#8A7EB0] dark:text-[#A99EC9]">
                  {trialDaysLeft} day{trialDaysLeft === 1 ? "" : "s"} left
                </span>
              )}
            </div>
          </div>
          <Button
            variant="subtle"
            size="sm"
            className="mt-5 w-full justify-between"
            onClick={() => navigate("/app/billing")}
          >
            <span>Manage subscription</span>
            <ArrowRight size={14} />
          </Button>
        </section>
      </div>

      {/* Charts Row */}
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <ChartCard title="Daily message & automation activity" subtitle="Last 30 days from PostgreSQL">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activityChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9E8F1" className="dark:opacity-15" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#8A7EB0" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#8A7EB0" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: "1px solid #E9E8F1",
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {activityChart.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="AI vs human responses" subtitle="Replies sent across your workspace">
          {hasResponseSplit ? (
            <div className="flex h-64 flex-col items-center justify-center">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={aiVsHumanData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={70}
                      paddingAngle={4}
                    >
                      {aiVsHumanData.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex items-center gap-5 text-xs">
                {aiVsHumanData.map((item) => (
                  <span key={item.name} className="flex items-center gap-1.5 text-[#8A7EB0] dark:text-[#A99EC9]">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                    <span>{item.name}:</span>
                    <span className="font-semibold tabular-nums text-[#17152C] dark:text-[#F6F3FF]">
                      {item.value}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              icon={Bot}
              title="No replies sent yet"
              description="Once AI or team replies are delivered, the split will appear here."
            />
          )}
        </ChartCard>
      </div>

      {/* Recent Conversations & Recent Activity */}
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard
          title="Recent conversations"
          action={
            <Button variant="ghost" size="sm" onClick={() => navigate("/app/inbox")}>
              Open inbox
            </Button>
          }
        >
          {overview.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : stats.recent_conversations?.length ? (
            <div className="divide-y divide-[#E9E8F1] dark:divide-[#2C1F54]">
              {stats.recent_conversations.map((c: any) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => navigate("/app/inbox")}
                  className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-[#F7F7FB] dark:hover:bg-[#191136]/50 rounded-lg px-2 -mx-2"
                >
                  <Avatar name={c.customer_display_name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#17152C] dark:text-[#F6F3FF]">
                      {c.customer_display_name}
                    </p>
                    <p className="truncate text-xs text-[#8A7EB0] dark:text-[#A99EC9]">
                      {c.last_message_preview || "No messages yet"}
                    </p>
                  </div>
                  {c.unread_count > 0 && (
                    <Badge tone="violet" className="font-mono tabular-nums">
                      {c.unread_count}
                    </Badge>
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

        <ChartCard
          title="Recent automation activity"
          action={
            <Button variant="ghost" size="sm" onClick={() => navigate("/app/automation")}>
              View logs
            </Button>
          }
        >
          {overview.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : stats.recent_activity?.length ? (
            <div className="divide-y divide-[#E9E8F1] dark:divide-[#2C1F54]">
              {stats.recent_activity.map((a: any) => (
                <div key={a.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium capitalize text-[#17152C] dark:text-[#F6F3FF]">
                      {String(a.action).replaceAll("_", " ")}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#8A7EB0] dark:text-[#A99EC9]">
                      {a.detail}
                    </p>
                  </div>
                  <Badge tone={a.status === "failed" ? "error" : "success"}>{a.status}</Badge>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Workflow}
              title="No automation activity"
              description="Incoming DM automation events and errors will be logged here."
            />
          )}
        </ChartCard>
      </div>
    </div>
  );
}
