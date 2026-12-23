import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, Bot, MessageSquareText, Users, Workflow } from "lucide-react";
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
import {
  ChartCard,
  EmptyState,
  PageHeader,
  StatCard,
  Tabs,
} from "../../components/ui";

export default function AnalyticsPage() {
  const [days, setDays] = useState<"7" | "30" | "90">("30");

  const usage = useQuery({
    queryKey: ["analytics-usage", Number(days)],
    queryFn: async () => (await api.get("/analytics/usage/", { params: { days: Number(days) } })).data,
  });

  const conv = useQuery({
    queryKey: ["analytics-conversations"],
    queryFn: async () => (await api.get("/analytics/conversations/")).data,
  });

  const u = usage.data || {};
  const c = conv.data || {};

  const successRate = useMemo(() => {
    const ok = Number(u.automation_succeeded ?? 0);
    const fail = Number(u.automation_failed ?? 0);
    return ok + fail > 0 ? `${Math.round((ok / (ok + fail)) * 100)}%` : "—";
  }, [u.automation_succeeded, u.automation_failed]);

  const chartData = [
    { name: "Incoming", count: u.incoming_messages ?? 0, fill: "#16A34A" },
    { name: "Outgoing", count: u.outgoing_messages ?? 0, fill: "#4ADE80" },
    { name: "AI Drafts", count: u.ai_suggestions ?? 0, fill: "#F59E0B" },
    { name: "Approved", count: u.approved_suggestions ?? 0, fill: "#10B981" },
    { name: "Auto Replies", count: u.ai_replies ?? 0, fill: "#15803D" },
    { name: "Comments", count: u.comment_replied ?? 0, fill: "#84CC16" },
  ];

  const responseSplit = [
    { name: "AI Replies", value: (u.ai_replies ?? 0) + (u.approved_suggestions ?? 0), color: "#15803D" },
    { name: "Human Replies", value: c.human_replies ?? 0, color: "#84CC16" },
  ];

  return (
    <div className="mx-auto max-w-[1320px] space-y-6">
      <PageHeader
        title="Analytics"
        description="Real-time messaging, AI usage, and automation performance calculated from PostgreSQL."
        action={
          <Tabs
            layoutId="analytics-range"
            active={days}
            onChange={setDays}
            tabs={[
              { id: "7", label: "7 days" },
              { id: "30", label: "30 days" },
              { id: "90", label: "90 days" },
            ]}
          />
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Messages" value={u.total_messages ?? 0} icon={MessageSquareText} tone="violet" loading={usage.isLoading} />
        <StatCard label="AI replies" value={u.ai_replies ?? 0} icon={Bot} tone="success" loading={usage.isLoading} />
        <StatCard label="Human replies" value={c.human_replies ?? 0} icon={Users} tone="info" loading={conv.isLoading} />
        <StatCard label="Success rate" value={successRate} icon={Activity} tone="violet" loading={usage.isLoading} />
        <StatCard label="Automation runs" value={u.automation_succeeded ?? 0} icon={Workflow} tone="success" loading={usage.isLoading} />
        <StatCard label="Failed runs" value={u.automation_failed ?? 0} icon={AlertTriangle} tone="error" loading={usage.isLoading} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <ChartCard title="Message & automation volume" subtitle={`Last ${days} days`}>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE9E0" className="dark:opacity-15" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#69907A" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#69907A" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #DCE9E0", fontSize: 12 }} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="AI vs human split" subtitle="Delivered replies breakdown">
          {responseSplit.some((d) => d.value > 0) ? (
            <div className="flex h-72 flex-col items-center justify-center">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={responseSplit} dataKey="value" nameKey="name" innerRadius={56} outerRadius={80} paddingAngle={4}>
                      {responseSplit.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex items-center gap-6 text-xs">
                {responseSplit.map((entry) => (
                  <span key={entry.name} className="flex items-center gap-1.5 text-[#69907A] dark:text-[#8CB39B]">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                    {entry.name}:{" "}
                    <strong className="tabular-nums text-[#0F2417] dark:text-[#F2FAF4]">
                      {entry.value}
                    </strong>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              icon={Bot}
              title="No reply data yet"
              description="Metrics populate automatically as conversations receive AI or human responses."
            />
          )}
        </ChartCard>
      </div>

      <ChartCard title="AI usage & conversation breakdown" subtitle="Token counts reflect recorded Gemini API calls; cost data is omitted when not reported by the backend">
        <div className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Incoming messages", u.incoming_messages ?? 0],
            ["Outgoing messages", u.outgoing_messages ?? 0],
            ["AI generation calls", u.ai_calls ?? 0],
            ["AI failed calls", u.ai_failed_calls ?? 0],
            ["Input tokens", (u.input_tokens ?? 0).toLocaleString()],
            ["Output tokens", (u.output_tokens ?? 0).toLocaleString()],
            ["Open conversations", c.open ?? 0],
            ["Resolved conversations", c.resolved ?? 0],
            ["Comment replies logged", u.comment_replied ?? 0],
          ].map(([label, val]) => (
            <div
              key={String(label)}
              className="flex items-center justify-between border-b border-[#DCE9E0] py-2.5 dark:border-[#1E3A2A]"
            >
              <span className="text-[#69907A] dark:text-[#8CB39B]">{label}</span>
              <span className="font-mono text-xs font-semibold tabular-nums text-[#0F2417] dark:text-[#F2FAF4]">
                {val}
              </span>
            </div>
          ))}
        </div>
      </ChartCard>
    </div>
  );
}
