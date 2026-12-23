import { useQuery } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react";
import api from "../../services/api";
import PageShell, { Card } from "../../components/PageShell";

export default function InvoicesPage() {
  const invoices = useQuery({
    queryKey: ["invoices"],
    queryFn: async () => (await api.get("/billing/invoices/")).data,
  });
  return (
    <PageShell
      title="Invoices"
      description="Download and review billing invoices."
    >
      <Card>
        {invoices.data?.length ? (
          <div className="divide-y divide-slate-100">
            {invoices.data.map((i: any) => (
              <div
                key={i.id}
                className="flex items-center gap-4 py-4"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-500">
                  <FileText size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{i.number}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    ₹{(i.amount_subunit / 100).toLocaleString()} · {i.status}
                  </p>
                </div>
                {i.hosted_url && (
                  <a
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700"
                    href={i.hosted_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Download size={14} />
                    View
                  </a>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="py-12 text-center">
            <FileText className="mx-auto text-slate-300" size={40} />
            <p className="mt-3 font-bold">No invoices available</p>
            <p className="mt-1 text-sm text-slate-500">
              Paid subscriptions will generate invoices here.
            </p>
          </div>
        )}
      </Card>
    </PageShell>
  );
}
