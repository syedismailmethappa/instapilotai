import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, AlertTriangle, Info, CheckCircle2, XCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import PageShell, { Card, buttonClass } from "../../components/PageShell";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await api.get("/notifications/")).data,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read/`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markAllRead = useMutation({
    mutationFn: () => api.post("/notifications/read-all/", {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const items = data?.results || [];

  const severityIcon = (severity: string) => {
    if (severity === "success") return <CheckCircle2 size={18} className="text-emerald-600" />;
    if (severity === "warning") return <AlertTriangle size={18} className="text-amber-600" />;
    if (severity === "error") return <XCircle size={18} className="text-rose-600" />;
    return <Info size={18} className="text-brand-600" />;
  };

  return (
    <PageShell
      title="Notifications"
      description="Stay informed about Instagram connections, conversations, automation alerts, and billing."
      action={
        <button
          className={buttonClass}
          onClick={() => markAllRead.mutate()}
          disabled={!data?.unread_count || markAllRead.isPending}
        >
          <CheckCheck size={16} />
          Mark all read
        </button>
      }
    >
      <Card>
        {isLoading && <p className="py-8 text-center text-sm text-slate-500">Loading notifications…</p>}
        {isError && (
          <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">
            Unable to load notifications from the database.
          </p>
        )}
        {!isLoading && !isError && items.length === 0 && (
          <div className="py-12 text-center">
            <Bell className="mx-auto text-slate-300" size={38} />
            <p className="mt-3 font-bold">No notifications yet</p>
            <p className="mt-1 text-sm text-slate-500">
              Account connections, incoming DM alerts, and automation updates will appear here.
            </p>
          </div>
        )}
        {items.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((n: any) => (
              <div
                key={n.id}
                className={`flex items-start gap-4 py-4 ${n.is_read ? "opacity-75" : ""}`}
              >
                <span className="mt-0.5 shrink-0">{severityIcon(n.severity)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-brand-600" />}
                    <span className="ml-auto text-xs text-slate-400">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{n.message}</p>
                  <div className="mt-2 flex items-center gap-3">
                    {n.action_url && (
                      <button
                        className="text-xs font-semibold text-brand-600 hover:underline"
                        onClick={() => navigate(n.action_url)}
                      >
                        Open
                      </button>
                    )}
                    {!n.is_read && (
                      <button
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                        onClick={() => markRead.mutate(n.id)}
                      >
                        Mark as read
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </PageShell>
  );
}
