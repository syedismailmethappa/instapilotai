import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Send, Trash2, UserPlus, Users } from "lucide-react";
import api from "../../services/api";
import PageShell, { Card, Field, inputClass, buttonClass } from "../../components/PageShell";

export default function TeamPage() {
  const qc = useQueryClient();
  const team = useQuery({
    queryKey: ["team"],
    queryFn: async () => (await api.get("/organizations/team/")).data,
  });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("agent");
  const [feedback, setFeedback] = useState<string | null>(null);

  const invite = useMutation({
    mutationFn: () => api.post("/organizations/team/invite/", { email, role }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["team"] });
      setEmail("");
      setFeedback(res.data?.detail || "Invitation created.");
    },
    onError: (ex: any) => {
      setFeedback(ex.response?.data?.detail || "Unable to send invitation.");
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/organizations/team/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["team"] }),
  });

  return (
    <PageShell
      title="Team"
      description="Invite teammates and manage organization role-based access."
      action={
        <button className={buttonClass} onClick={() => document.getElementById("invite")?.focus()}>
          <UserPlus size={16} />
          Invite member
        </button>
      }
    >
      {feedback && (
        <div className="rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm text-brand-900">
          {feedback}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <Card title="Send invitation">
          <Field label="Email address">
            <div className="relative">
              <Mail className="absolute left-3.5 top-3 text-slate-400" size={17} />
              <input
                id="invite"
                type="email"
                className={`${inputClass} pl-10`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teammate@company.com"
              />
            </div>
          </Field>
          <div className="mt-4">
            <Field label="Role">
              <select className={inputClass} value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="agent">Agent — manage conversations</option>
                <option value="admin">Admin — manage workspace</option>
              </select>
            </Field>
          </div>
          <button
            className={`${buttonClass} mt-5 w-full`}
            onClick={() => invite.mutate()}
            disabled={!email || invite.isPending}
          >
            <Send size={16} />
            {invite.isPending ? "Sending…" : "Send invitation"}
          </button>
        </Card>

        <Card title="Team members & pending invitations">
          {team.data?.length ? (
            <div className="space-y-3">
              {team.data.map((m: any) => (
                <div
                  key={m.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700"
                >
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-brand-100 to-violet-200 text-sm font-bold text-brand-700">
                    {(m.user?.email || m.email || "U").charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{m.user?.email || m.email}</p>
                    <p className="mt-1 text-xs capitalize text-slate-500">{m.role}</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${
                      m.status === "invited"
                        ? "bg-amber-50 text-amber-700"
                        : m.is_active
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {m.status || (m.is_active ? "Active" : "Inactive")}
                  </span>
                  {m.role !== "owner" && (
                    <button
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      onClick={() => {
                        if (confirm(`Remove ${m.email}?`)) remove.mutate(m.id);
                      }}
                      aria-label="Remove member"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center">
              <Users className="mx-auto text-slate-300" size={36} />
              <p className="mt-3 text-sm text-slate-500">No team members found.</p>
            </div>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
