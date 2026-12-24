import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Clock3,
  CreditCard,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import {
  Badge,
  Button,
  ChartCard,
  ConfirmationDialog,
  DataTable,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
} from "../../components/ui";
import { useToast } from "../../components/ui/ToastContext";

export default function BillingPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const sub = useQuery({
    queryKey: ["subscription"],
    queryFn: async () => (await api.get("/billing/subscription/")).data,
  });
  const plans = useQuery({
    queryKey: ["billing-plans"],
    queryFn: async () => (await api.get("/billing/plans/")).data,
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
      toast({ title: "Subscription canceled", variant: "success" });
    },
    onError: (ex: any) => {
      toast({
        title: "Could not cancel subscription",
        description: ex.response?.data?.detail || "Please try again.",
        variant: "error",
      });
    },
  });

  const trialDaysLeft = (() => {
    const end = sub.data?.trial_ends_at;
    if (!end) return null;
    const diff = Math.ceil((new Date(end).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
  })();

  const planList: any[] = Array.isArray(plans.data) ? plans.data : [];
  const paymentList: any[] = Array.isArray(payments.data) ? payments.data : [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1320px] space-y-6"
    >
      <PageHeader
        title="Billing"
        description="Review your current plan, free trial status, invoices, and payment history."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/app/invoices">
              <Button variant="secondary">
                <FileText size={15} />
                Invoices
              </Button>
            </Link>
            <Button
              variant="secondary"
              className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/15"
              onClick={() => setConfirmCancel(true)}
            >
              Cancel subscription
            </Button>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <ChartCard title="Current subscription">
            {sub.isLoading ? (
              <LoadingSkeleton rows={2} />
            ) : (
              <dl className="grid gap-5 sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#825E80] dark:text-[#C9ADC4]">
                    Status
                  </dt>
                  <dd className="mt-2">
                    <Badge
                      tone={
                        sub.data?.status === "active"
                          ? "success"
                          : sub.data?.status === "trialing"
                            ? "violet"
                            : "warning"
                      }
                      className="capitalize"
                    >
                      {sub.data?.status || "—"}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#825E80] dark:text-[#C9ADC4]">
                    Plan
                  </dt>
                  <dd className="mt-2 text-sm font-semibold text-[#22102B] dark:text-[#FFF7FB]">
                    {sub.data?.plan_name || "Trial plan"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#825E80] dark:text-[#C9ADC4]">
                    Trial ends
                  </dt>
                  <dd className="mt-2 font-mono text-sm font-semibold tabular-nums text-[#22102B] dark:text-[#FFF7FB]">
                    {sub.data?.trial_ends_at
                      ? new Date(sub.data.trial_ends_at).toLocaleDateString()
                      : "—"}
                  </dd>
                  {trialDaysLeft !== null && sub.data?.status === "trialing" && (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#C13584] dark:text-[#F77737]">
                      <Clock3 size={12} />
                      {trialDaysLeft} {trialDaysLeft === 1 ? "day" : "days"} remaining
                    </p>
                  )}
                </div>
              </dl>
            )}
          </ChartCard>

          {planList.length > 0 && (
            <ChartCard
              title="Available plans"
              subtitle="Live plans configured in your billing catalog."
            >
              <div className="grid gap-3.5 md:grid-cols-3">
                {planList.map((plan: any) => {
                  const isCurrent =
                    sub.data?.plan_name && sub.data.plan_name === plan.name;
                  return (
                    <div
                      key={plan.id || plan.slug || plan.name}
                      className={`flex flex-col rounded-xl border p-4 ${
                        isCurrent
                          ? "border-[#C13584] bg-[#FCEAF4]/60 dark:border-[#F77737] dark:bg-[#C13584]/15"
                          : "border-[#F0DCE8] dark:border-[#341B44]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#22102B] dark:text-[#FFF7FB]">
                          {plan.name}
                        </p>
                        {isCurrent && <Badge tone="violet">Current</Badge>}
                      </div>
                      <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#22102B] dark:text-[#FFF7FB]">
                        {plan.currency === "INR" ? "₹" : plan.currency ? `${plan.currency} ` : ""}
                        {typeof plan.price_subunit === "number"
                          ? (plan.price_subunit / 100).toLocaleString()
                          : plan.price ?? "—"}
                        {plan.interval && (
                          <span className="ml-1 font-sans text-xs font-normal text-[#825E80] dark:text-[#C9ADC4]">
                            /{plan.interval}
                          </span>
                        )}
                      </p>
                      {plan.description && (
                        <p className="mt-2 text-xs leading-5 text-[#825E80] dark:text-[#C9ADC4]">
                          {plan.description}
                        </p>
                      )}
                      {Array.isArray(plan.features) && plan.features.length > 0 && (
                        <ul className="mt-3 space-y-1.5 text-xs text-[#4C2C52] dark:text-[#DFC4DB]">
                          {plan.features.slice(0, 4).map((feat: string, idx: number) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <Check size={13} className="mt-0.5 shrink-0 text-[#E1306C]" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </ChartCard>
          )}

          <ChartCard
            title="Payment history"
            action={
              <Link
                to="/app/invoices"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#C13584] hover:underline dark:text-[#F77737]"
              >
                View invoices
                <ArrowRight size={13} />
              </Link>
            }
          >
            {payments.isLoading ? (
              <LoadingSkeleton rows={3} />
            ) : (
              <DataTable
                rows={paymentList}
                columns={[
                  {
                    key: "provider_payment_id",
                    header: "Payment ID",
                    render: (p: any) => (
                      <span className="font-mono text-xs text-[#22102B] dark:text-[#FFF7FB]">
                        {p.provider_payment_id}
                      </span>
                    ),
                  },
                  {
                    key: "amount",
                    header: "Amount",
                    render: (p: any) => (
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#22102B] dark:text-[#FFF7FB]">
                        {p.currency} {(p.amount_subunit / 100).toLocaleString()}
                      </span>
                    ),
                  },
                  {
                    key: "status",
                    header: "Status",
                    align: "right",
                    render: (p: any) => (
                      <Badge tone={p.status === "failed" ? "error" : "success"} className="capitalize">
                        {p.status}
                      </Badge>
                    ),
                  },
                ]}
                empty={
                  <EmptyState
                    icon={CreditCard}
                    title="No payments recorded"
                    description="Completed subscription charges will appear here."
                  />
                }
              />
            )}
          </ChartCard>
        </div>

        <ChartCard title="Secure billing">
          <div className="text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-[#FFF2F7] text-[#C13584] dark:bg-[#FFF2F7]0/15 dark:text-[#FCAF45]">
              <ShieldCheck size={22} />
            </span>
            <p className="mt-4 text-sm font-semibold text-[#22102B] dark:text-[#FFF7FB]">
              Protected payments
            </p>
            <p className="mt-2 text-xs leading-5 text-[#825E80] dark:text-[#C9ADC4]">
              Card details never pass through or remain on Metha Insta Automation servers.
            </p>
          </div>
        </ChartCard>
      </div>

      <ConfirmationDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => cancel.mutate()}
        title="Cancel subscription"
        description="Are you sure you want to cancel your current subscription? Your workspace data will remain safely preserved."
        confirmLabel="Cancel subscription"
        loading={cancel.isPending}
      />
    </motion.div>
  );
}
