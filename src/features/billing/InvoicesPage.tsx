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
                  <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#22102B] dark:text-[#FFF7FB]">
                    <FileText size={15} className="text-[#C13584] dark:text-[#F77737]" />
                    {i.number}
                  </span>
                ),
              },
              {
                key: "amount",
                header: "Amount",
                render: (i: any) => (
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#22102B] dark:text-[#FFF7FB]">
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#F0DCE8] px-2.5 py-1.5 text-xs font-medium text-[#22102B] transition hover:bg-[#FBF2F7] dark:border-[#341B44] dark:text-[#FFF7FB] dark:hover:bg-[#1E1028]"
                    >
                      <Download size={13} />
                      View
                    </a>
                  ) : (
                    <span className="text-xs text-[#825E80]">—</span>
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
