import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowLeft, Download, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import {
  Badge,
  Button,
  ChartCard,
  DataTable,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
} from "../../components/ui";

export default function InvoicesPage() {
  const invoices = useQuery({
    queryKey: ["invoices"],
    queryFn: async () => (await api.get("/billing/invoices/")).data,
  });
  const rows: any[] = Array.isArray(invoices.data) ? invoices.data : [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1100px] space-y-6"
    >
      <PageHeader
        title="Invoices"
        description="Download and review billing invoices."
        action={
          <Link to="/app/billing">
            <Button variant="secondary">
              <ArrowLeft size={15} />
              Back to billing
            </Button>
          </Link>
        }
      />

      <ChartCard title="Invoice history">
        {invoices.isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : (
          <DataTable
            rows={rows}
            columns={[
              {
                key: "number",
                header: "Invoice",
                render: (i: any) => (
                  <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                    <FileText size={15} className="text-[#6246EA] dark:text-[#9B8AFB]" />
                    {i.number}
                  </span>
                ),
              },
              {
                key: "amount",
                header: "Amount",
                render: (i: any) => (
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#17152C] dark:text-[#F6F3FF]">
                    ₹{(i.amount_subunit / 100).toLocaleString()}
                  </span>
                ),
              },
              {
                key: "status",
                header: "Status",
                render: (i: any) => (
                  <Badge tone={i.status === "paid" ? "success" : "neutral"} className="capitalize">
                    {i.status}
                  </Badge>
                ),
              },
              {
                key: "action",
                header: "Download",
                align: "right",
                render: (i: any) =>
                  i.hosted_url ? (
                    <a
                      href={i.hosted_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9E8F1] px-2.5 py-1.5 text-xs font-medium text-[#17152C] transition hover:bg-[#F7F7FB] dark:border-[#2C1F54] dark:text-[#F6F3FF] dark:hover:bg-[#191136]"
                    >
                      <Download size={13} />
                      View
                    </a>
                  ) : (
                    <span className="text-xs text-[#8A7EB0]">—</span>
                  ),
              },
            ]}
            empty={
              <EmptyState
                icon={FileText}
                title="No invoices available"
                description="Paid subscriptions will generate downloadable invoices here."
              />
            }
          />
        )}
      </ChartCard>
    </motion.div>
  );
}
