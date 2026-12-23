import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CreditCard, ShieldCheck } from "lucide-react";
import api from "../../services/api";
import PageShell, { Card } from "../../components/PageShell";

export default function BillingPage() {
  const qc = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const sub = useQuery({
    queryKey: ["subscription"],
    queryFn: async () => (await api.get("/billing/subscription/")).data,
  });
  const payments = useQuery({
    queryKey: ["payments"],
    queryFn: async () => (await api.get("/billing/payments/")).data,
  });
  const cancel = useMutation({
    mutationFn: () => api.post("/billing/cancel/", {}),
    onSuccess: () => {
      setConfirmCancel(false);
      qc.invalidateQueries({ queryKey: ["subscription"] });
    },
  });
  return (
    <PageShell
      title="Billing"
      description="Review subscription status, invoices, and payment history."
      action={
        confirmCancel ? (
          <div className="flex items-center gap-2">
            <button
              className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate()}
            >
              {cancel.isPending ? "Canceling..." : "Confirm cancel"}
            </button>
            <button
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              onClick={() => setConfirmCancel(false)}
            >
              Keep plan
            </button>
          </div>
        ) : (
          <button
            className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"
            onClick={() => setConfirmCancel(true)}
          >
            Cancel subscription
          </button>
        )
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Card title="Current subscription">
            <dl className="grid gap-5 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Status
                </dt>
                <dd className="mt-2 font-bold capitalize">
                  {sub.data?.status || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Trial ends
                </dt>
                <dd className="mt-2 font-bold">
                  {sub.data?.trial_ends_at
                    ? new Date(sub.data.trial_ends_at).toLocaleDateString()
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Plan
                </dt>
                <dd className="mt-2 font-bold">
                  {sub.data?.plan_name || "Trial plan"}
                </dd>
              </div>
            </dl>
          </Card>
          <Card title="Payment history">
            {payments.data?.length ? (
              <div className="divide-y divide-slate-100">
                {payments.data.map((p: any) => (
                  <div key={p.id} className="flex items-center gap-3 py-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-slate-500">
                      <CreditCard size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {p.provider_payment_id}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {p.currency} · {p.amount_subunit / 100}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold capitalize text-emerald-700">
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center">
                <CreditCard className="mx-auto text-slate-300" size={36} />
                <p className="mt-3 text-sm text-slate-500">
                  No payments recorded.
                </p>
              </div>
            )}
          </Card>
        </div>
        <Card title="Secure billing">
          <div className="text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
              <ShieldCheck size={22} />
            </span>
            <p className="mt-4 text-sm font-bold">Protected payments</p>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Card details never pass through or remain on InstaPilot AI servers.
            </p>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
