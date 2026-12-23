import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  MessageSquareText,
  Bot,
  Workflow,
  Inbox,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import PageShell, { Card } from "../../components/PageShell";

export default function DashboardPage() {
  const navigate = useNavigate();
  const overview = useQuery({
    queryKey: ["analytics-overview"],
    queryFn: async () => (await api.get("/analytics/overview/")).data,
  });
  const stats = overview.data || {};

  const metrics = [
    {
      label: "Instagram accounts",
      value: stats.active_instagram_accounts,
      icon: Camera,
      color: "text-fuchsia-600 bg-fuchsia-50",
    },
    {
      label: "Conversations",
      value: stats.total_conversations,
      icon: MessageSquareText,
      color: "text-violet-600 bg-violet-50",
    },
    {
      label: "Incoming messages",
      value: stats.incoming_messages,
      icon: Inbox,
      color: "text-sky-600 bg-sky-50",
    },
    {
      label: "Automated replies",
      value: stats.automated_messages,
      icon: Bot,
      color: "text-emerald-600 bg-emerald-50",
    },
    {
      label: "Active rules",
      value: stats.active_rules,
      icon: Workflow,
      color: "text-amber-600 bg-amber-50",
    },
    {
      label: "AI requests",
      value: stats.ai_requests,
      icon: Sparkles,
      color: "text-brand-600 bg-brand-50",
    },
  ];

  return (
    <PageShell
      title="Dashboard"
      description="Live workspace metrics calculated directly from your PostgreSQL database."
      action={
        <button
          onClick={() => overview.refetch()}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <RefreshCw size={15} className={overview.isFetching ? "animate-spin" : ""} />
          Refresh
        </button>
      }
    >
      {overview.isError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          Unable to load dashboard metrics from the server.
        </div>
      )}

      {stats.auto_reply_status && (
        <Card title="Automatic AI replies status">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                  stats.auto_reply_status.active
                    ? "bg-emerald-50 text-emerald-600"
                    : "bg-amber-50 text-amber-600"
                }`}
              >
                {stats.auto_reply_status.active ? (
                  <CheckCircle2 size={20} />
                ) : (
                  <AlertTriangle size={20} />
                )}
              </span>
              <div>
                <p className="font-bold text-slate-950 dark:text-white">
                  {stats.auto_reply_status.active
                    ? "Automatic AI replies are active"
                    : stats.auto_reply_status.automation_mode === "suggest"
                      ? "Suggest Mode — drafts saved for manual approval"
                      : stats.auto_reply_status.automation_mode === "off"
                        ? "Automatic AI replies are turned off"
                        : "Automatic AI replies need attention"}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <span>Mode: {String(stats.auto_reply_status.automation_mode || "suggest").toUpperCase()}</span>
                  <span>
                    Instagram: {stats.auto_reply_status.connected_accounts > 0 ? "Connected" : "Not connected"}
                  </span>
                  <span>
                    Webhooks: {stats.auto_reply_status.webhook_subscribed_accounts > 0 ? "Subscribed" : "Not subscribed"}
                  </span>
                  <span>
                    Gemini AI: {stats.auto_reply_status.gemini_configured ? "Configured" : "Missing API key"}
                  </span>
                  {stats.auto_reply_status.recent_failures > 0 && (
                    <span className="font-semibold text-rose-600">
                      {stats.auto_reply_status.recent_failures} failure(s) in last 24h
                    </span>
                  )}
                </div>
                {stats.auto_reply_status.blockers?.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-amber-800 dark:text-amber-300">
                    {stats.auto_reply_status.blockers.map((b: string, idx: number) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                )}
                {stats.auto_reply_status.recent_failures_detail?.length > 0 && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
                    <p className="font-semibold">Recent automation errors:</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {stats.auto_reply_status.recent_failures_detail.map((f: any) => (
                        <li key={f.id}>
                          <span className="font-semibold capitalize">{String(f.action).replaceAll("_", " ")}:</span>{" "}
                          {f.detail}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => navigate("/app/ai")}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                AI Settings
              </button>
              <button
                onClick={() => navigate("/app/instagram")}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Instagram Setup
              </button>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map(({ label, value, icon: Icon, color }) => (
          <Card key={label}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">{label}</p>
                <p className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                  {overview.isLoading ? "…" : (value ?? 0)}
                </p>
              </div>
              <span className={`grid h-10 w-10 place-items-center rounded-xl ${color}`}>
                <Icon size={19} />
              </span>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Recent conversations">
          {stats.recent_conversations?.length ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.recent_conversations.map((c: any) => (
                <button
                  key={c.id}
                  onClick={() => navigate("/app/inbox")}
                  className="flex w-full items-center gap-3 py-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
                    {(c.customer_display_name || "U").charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{c.customer_display_name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {c.last_message_preview || "No messages yet"}
                    </p>
                  </div>
                  {c.unread_count > 0 && (
                    <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {c.unread_count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-slate-500">
              No Instagram conversations received yet. Connect an Instagram Professional account to receive real messages via webhook.
            </div>
          )}
        </Card>

        <Card title="Recent automation activity">
          {stats.recent_activity?.length ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.recent_activity.map((a: any) => (
                <div key={a.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold capitalize">{String(a.action).replaceAll("_", " ")}</p>
                    <p className="truncate text-xs text-slate-500">{a.detail}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      a.status === "failed"
                        ? "bg-rose-50 text-rose-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {a.status}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-slate-500">
              No automation activity recorded yet.
            </div>
          )}
        </Card>
      </div>

      <Card title="Workspace setup">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: Camera, title: "Connect Instagram", copy: "Authorize a professional account via Meta OAuth", to: "/app/instagram" },
            { icon: Bot, title: "Configure Gemini AI", copy: "Set tone, knowledge base, and Suggest/Auto mode", to: "/app/ai" },
            { icon: Workflow, title: "Create automation rules", copy: "Configure DM and comment keyword workflows", to: "/app/automation" },
          ].map(({ icon: Icon, title, copy, to }, i) => (
            <button
              key={title}
              onClick={() => navigate(to)}
              className="group rounded-2xl border border-slate-200 p-4 text-left transition hover:border-brand-200 hover:bg-brand-50/40 dark:border-slate-700"
            >
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-brand-600 group-hover:text-white">
                <Icon size={18} />
              </span>
              <div className="mt-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold">{title}</p>
                  <p className="mt-1 text-xs text-slate-500">{copy}</p>
                </div>
                <ArrowRight size={16} className="text-slate-300 group-hover:text-brand-600" />
              </div>
              <span className="mt-4 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Step {i + 1}
              </span>
            </button>
          ))}
        </div>
      </Card>
    </PageShell>
  );
}
