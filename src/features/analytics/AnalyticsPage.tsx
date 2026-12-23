import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, CheckCircle2, MessageSquareText, Workflow } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api from "../../services/api";
import PageShell, { Card } from "../../components/PageShell";

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const usage = useQuery({
    queryKey: ["analytics-usage", days],
    queryFn: async () => (await api.get("/analytics/usage/", { params: { days } })).data,
  });
  const conv = useQuery({
    queryKey: ["analytics-conversations"],
    queryFn: async () => (await api.get("/analytics/conversations/")).data,
  });

  const u = usage.data || {};
  const metrics = [
    { label: "Total messages", value: u.total_messages ?? 0, icon: MessageSquareText, color: "bg-sky-50 text-sky-600" },
    { label: "AI replies & suggestions", value: u.ai_calls ?? 0, icon: Bot, color: "bg-violet-50 text-violet-600" },
    { label: "Automation success", value: u.automation_succeeded ?? 0, icon: Workflow, color: "bg-emerald-50 text-emerald-600" },
    { label: "Resolved conversations", value: conv.data?.resolved ?? 0, icon: CheckCircle2, color: "bg-brand-50 text-brand-600" },
  ];

  const chartData = [
    { name: "Incoming", count: u.incoming_messages ?? 0 },
    { name: "Outgoing", count: u.outgoing_messages ?? 0 },
    { name: "AI Suggest", count: u.ai_suggestions ?? 0 },
    { name: "Approved", count: u.approved_suggestions ?? 0 },
    { name: "Auto Replies", count: u.ai_replies ?? 0 },
    { name: "Comments", count: u.comment_replied ?? 0 },
  ];

  return (
    <PageShell
      title="Analytics"
      description="Real metrics calculated from PostgreSQL database records."
      action={
        <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`rounded-lg px-3 py-1.5 ${
                days === d ? "bg-brand-600 text-white" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map(({ label, value, icon: Icon, color }) => (
          <Card key={label}>
            <div className="flex items-center justify-between">
              <span className={`grid h-10 w-10 place-items-center rounded-xl ${color}`}>
                <Icon size={19} />
              </span>
              <span className="text-xs text-slate-400">Last {days}d</span>
            </div>
            <p className="mt-4 text-sm font-medium text-slate-500">{label}</p>
            <p className="mt-1 text-3xl font-bold">{usage.isLoading ? "…" : value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Card title="Message & automation volume">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#5846e8" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Automation & AI breakdown">
          <div className="space-y-3 text-sm">
            {[
              ["Incoming messages", u.incoming_messages ?? 0],
              ["Outgoing messages", u.outgoing_messages ?? 0],
              ["Human replies", conv.data?.human_replies ?? 0],
              ["Automation failures", u.automation_failed ?? 0],
              ["AI failed calls", u.ai_failed_calls ?? 0],
              ["Estimated tokens used", (u.input_tokens ?? 0) + (u.output_tokens ?? 0)],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="flex items-center justify-between border-b border-slate-100 pb-2.5 last:border-0 dark:border-slate-800"
              >
                <span className="text-slate-500">{label}</span>
                <span className="font-bold tabular-nums">{val}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
