import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Building2, CreditCard, Users, Webhook } from "lucide-react";
import api from "../../services/api";
import {
  Avatar,
  Badge,
  ChartCard,
  DataTable,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  StatCard,
} from "../../components/ui";

export default function AdminPage() {
  const overview = useQuery({
    queryKey: ["admin-overview"],
    queryFn: async () => (await api.get("/admin/overview/")).data,
  });
  const orgs = useQuery({
    queryKey: ["admin-orgs"],
    queryFn: async () => (await api.get("/admin/organizations/")).data,
  });

  const icons = [Building2, Users, CreditCard, Webhook];
  const entries = Object.entries(overview.data || {});
  const orgList: any[] = Array.isArray(orgs.data) ? orgs.data : [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1320px] space-y-6"
    >
      <PageHeader
        title="Platform Administration"
        description="Staff-only customer, subscription, and system overview."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {overview.isLoading
          ? Array.from({ length: 4 }).map((_, i) => (
              <StatCard key={i} label="Loading…" value={null} icon={icons[i]} loading />
            ))
          : entries.map(([key, value], i) => (
              <StatCard
                key={key}
                label={key.replaceAll("_", " ")}
                value={typeof value === "number" ? value : String(value)}
                icon={icons[i % icons.length]}
              />
            ))}
      </div>

      <ChartCard title="Organizations" subtitle="Registered customer workspaces on this instance.">
        {orgs.isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <DataTable
            rows={orgList}
            columns={[
              {
                key: "name",
                header: "Organization",
                render: (o: any) => (
                  <div className="flex items-center gap-3">
                    <Avatar name={o.name || "O"} size="sm" />
                    <span className="font-medium text-[#17152C] dark:text-[#F6F3FF]">
                      {o.name}
                    </span>
                  </div>
                ),
              },
              {
                key: "status",
                header: "Status",
                render: (o: any) => (
                  <Badge tone="success" className="capitalize">
                    {o.status || "Active"}
                  </Badge>
                ),
              },
              {
                key: "created_at",
                header: "Created",
                align: "right",
                render: (o: any) => (
                  <span className="font-mono text-xs tabular-nums text-[#8A7EB0] dark:text-[#A99EC9]">
                    {o.created_at ? new Date(o.created_at).toLocaleDateString() : "—"}
                  </span>
                ),
              },
            ]}
            empty={
              <EmptyState
                icon={Building2}
                title="No organizations found"
                description="Customer workspaces will appear here as they register."
              />
            }
          />
        )}
      </ChartCard>
    </motion.div>
  );
}
