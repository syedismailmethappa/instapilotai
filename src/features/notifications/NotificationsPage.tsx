import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  XCircle,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import {
  Button,
  ChartCard,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  Tabs,
  cn,
} from "../../components/ui";
import { useToast } from "../../components/ui/ToastContext";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [filter, setFilter] = useState<"all" | "unread" | "read">("all");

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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      toast({ title: "All notifications marked as read", variant: "success" });
    },
  });

  const allItems: any[] = data?.results || [];
  const unreadCount = allItems.filter((n) => !n.is_read).length;
  const readCount = allItems.length - unreadCount;
  const items =
    filter === "unread"
      ? allItems.filter((n) => !n.is_read)
      : filter === "read"
        ? allItems.filter((n) => n.is_read)
        : allItems;

  const severityMeta = (severity: string) => {
    if (severity === "success") {
      return {
        icon: CheckCircle2,
        cls: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
      };
    }
    if (severity === "warning") {
      return {
        icon: AlertTriangle,
        cls: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
      };
    }
    if (severity === "error") {
      return {
        icon: XCircle,
        cls: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
      };
    }
    return {
      icon: Info,
      cls: "bg-[#ECFDF3] text-[#16A34A] dark:bg-[#16A34A]/15 dark:text-[#4ADE80]",
    };
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1100px] space-y-6"
    >
      <PageHeader
        title="Notifications"
        description="Stay informed about Instagram connections, conversations, automation alerts, and billing."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <Tabs
              layoutId="notif-tabs"
              active={filter}
              onChange={setFilter}
              tabs={[
                { id: "all", label: "All", count: allItems.length },
                { id: "unread", label: "Unread", count: unreadCount },
                { id: "read", label: "Read", count: readCount },
              ]}
            />
            <Button
              variant="secondary"
              disabled={!data?.unread_count}
              loading={markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
            >
              <CheckCheck size={15} />
              Mark all read
            </Button>
          </div>
        }
      />

      <ChartCard title="Activity feed">
        {isLoading && <LoadingSkeleton rows={4} />}
        {isError && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            Unable to load notifications from the database.
          </p>
        )}
        {!isLoading && !isError && items.length === 0 && (
          <EmptyState
            icon={Bell}
            title={allItems.length ? `No ${filter} notifications` : "No notifications yet"}
            description="Account connections, incoming DM alerts, and automation updates will appear here."
          />
        )}
        {!isLoading && !isError && items.length > 0 && (
          <div className="divide-y divide-[#DCE9E0] dark:divide-[#1E3A2A]">
            {items.map((n: any) => {
              const meta = severityMeta(n.severity);
              const Icon = meta.icon;
              return (
                <div
                  key={n.id}
                  className={cn(
                    "flex items-start gap-3.5 py-4 transition-opacity",
                    n.is_read && "opacity-70",
                  )}
                >
                  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", meta.cls)}>
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#0F2417] dark:text-[#F2FAF4]">
                        {n.title}
                      </p>
                      {!n.is_read && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#16A34A]" aria-label="Unread" />
                      )}
                      <span className="ml-auto font-mono text-[11px] tabular-nums text-[#69907A] dark:text-[#8CB39B]">
                        {new Date(n.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-[#69907A] dark:text-[#8CB39B]">
                      {n.message}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-3">
                      {n.action_url && (
                        <button
                          type="button"
                          onClick={() => navigate(n.action_url)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#16A34A] hover:underline dark:text-[#4ADE80]"
                        >
                          Open
                          <ArrowUpRight size={13} />
                        </button>
                      )}
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => markRead.mutate(n.id)}
                          className="text-xs font-medium text-[#69907A] transition hover:text-[#0F2417] dark:text-[#8CB39B] dark:hover:text-[#F2FAF4]"
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ChartCard>
    </motion.div>
  );
}
