import { useQuery } from "@tanstack/react-query";
import { Building2, CreditCard, Users, Webhook } from "lucide-react";
import api from "../../services/api";
import PageShell, { Card } from "../../components/PageShell";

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
  return (
    <PageShell
      title="Platform administration"
      description="Staff-only customer, subscription, and system controls."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(overview.data || {}).map(([key, value], i) => {
          const Icon = icons[i % icons.length];
          return (
            <Card key={key}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {key.replaceAll("_", " ")}
                  </p>
                  <p className="mt-3 text-3xl font-bold">{String(value)}</p>
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <Icon size={18} />
                </span>
              </div>
            </Card>
          );
        })}
      </div>
      <Card title="Organizations">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wider text-slate-400">
                <th className="pb-3 font-bold">Organization</th>
                <th className="pb-3 font-bold">Status</th>
                <th className="pb-3 font-bold">Created</th>
              </tr>
            </thead>
            <tbody>
              {orgs.data?.map((o: any) => (
                <tr
                  key={o.id}
                  className="border-b border-slate-100 last:border-0"
                >
                  <td className="py-4">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-xs font-bold text-slate-600">
                        {(o.name || "O").charAt(0).toUpperCase()}
                      </span>
                      <span className="font-semibold">{o.name}</span>
                    </div>
                  </td>
                  <td>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                      {o.status || "Active"}
                    </span>
                  </td>
                  <td className="text-slate-500">
                    {o.created_at
                      ? new Date(o.created_at).toLocaleDateString()
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!orgs.data?.length && (
            <p className="py-10 text-center text-sm text-slate-500">
              No organizations found.
            </p>
          )}
        </div>
      </Card>
    </PageShell>
  );
}
