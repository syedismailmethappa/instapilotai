import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Trash2, Power, MessageCircle } from "lucide-react";
import api from "../../services/api";
import PageShell, { Card, Field, inputClass, buttonClass } from "../../components/PageShell";

export default function AutomationPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"rules" | "logs" | "comments">("rules");
  const [testMsg, setTestMsg] = useState("");
  const [testOutput, setTestOutput] = useState<{ ruleId: string; text: string; isError?: boolean } | null>(null);

  const rules = useQuery({
    queryKey: ["rules"],
    queryFn: async () => (await api.get("/automation/rules/")).data,
  });
  const logs = useQuery({
    queryKey: ["automation-logs"],
    queryFn: async () => (await api.get("/automation/logs/")).data,
  });
  const comments = useQuery({
    queryKey: ["automation-comments"],
    queryFn: async () => (await api.get("/automation/comments/")).data,
  });

  const [form, setForm] = useState({
    name: "",
    keyword: "",
    static_response: "",
    use_ai: true,
    is_active: true,
    trigger_type: "keyword",
    match_mode: "contains",
    reply_channel: "dm",
    priority: 100,
  });

  const save = useMutation({
    mutationFn: () => api.post("/automation/rules/", form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rules"] });
      setForm({
        name: "",
        keyword: "",
        static_response: "",
        use_ai: true,
        is_active: true,
        trigger_type: "keyword",
        match_mode: "contains",
        reply_channel: "dm",
        priority: 100,
      });
    },
  });

  const toggle = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      api.patch(`/automation/rules/${id}/`, { is_active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rules"] }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/automation/rules/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rules"] }),
  });

  const testRule = useMutation({
    mutationFn: async (id: string) =>
      (await api.post(`/automation/rules/${id}/test/`, { message: testMsg || "price please" })).data,
    onSuccess: (res, id) => {
      setTestOutput({
        ruleId: id,
        text: res.matched
          ? `Matched (${res.source}): ${res.reply_preview || "No reply body"}`
          : "Did not match this sample message.",
      });
      qc.invalidateQueries({ queryKey: ["automation-logs"] });
    },
    onError: (ex: any, id) => {
      setTestOutput({
        ruleId: id,
        text: ex.response?.data?.detail || "Rule test failed.",
        isError: true,
      });
    },
  });

  return (
    <PageShell
      title="Automation engine"
      description="Create DM and comment keyword rules with Suggest Mode safety and execution logs."
      action={
        <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900">
          {(["rules", "logs", "comments"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-lg px-3 py-1.5 capitalize ${
                tab === t ? "bg-brand-600 text-white" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      }
    >
      {tab === "rules" && (
        <div className="grid gap-5 lg:grid-cols-[400px_1fr]">
          <Card title="Create rule">
            <div className="space-y-3">
              <Field label="Rule name">
                <input
                  className={inputClass}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Pricing Inquiry Auto-Reply"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Trigger">
                  <select
                    className={inputClass}
                    value={form.trigger_type}
                    onChange={(e) => {
                      const tt = e.target.value;
                      setForm({
                        ...form,
                        trigger_type: tt,
                        reply_channel: tt === "comment" ? "comment_both" : "dm",
                      });
                    }}
                  >
                    <option value="keyword">DM Keyword</option>
                    <option value="dm_incoming">Any Incoming DM</option>
                    <option value="welcome">Welcome Message</option>
                    <option value="comment">Instagram Comment</option>
                  </select>
                </Field>
                <Field label="Match mode">
                  <select
                    className={inputClass}
                    value={form.match_mode}
                    onChange={(e) => setForm({ ...form, match_mode: e.target.value })}
                  >
                    <option value="contains">Contains</option>
                    <option value="exact">Exact</option>
                    <option value="starts_with">Starts with</option>
                  </select>
                </Field>
              </div>
              {form.trigger_type === "comment" && (
                <Field label="Comment reply channel">
                  <select
                    className={inputClass}
                    value={form.reply_channel}
                    onChange={(e) => setForm({ ...form, reply_channel: e.target.value })}
                  >
                    <option value="comment_public">Public reply</option>
                    <option value="comment_private">Private DM (1 per comment)</option>
                    <option value="comment_both">Public + Private DM</option>
                  </select>
                </Field>
              )}
              <Field label="Keywords (comma-separated)">
                <input
                  className={inputClass}
                  value={form.keyword}
                  onChange={(e) => setForm({ ...form, keyword: e.target.value })}
                  placeholder="price, cost, link"
                />
              </Field>
              <Field label="Predefined response (optional)">
                <textarea
                  className={inputClass}
                  rows={3}
                  value={form.static_response}
                  onChange={(e) => setForm({ ...form, static_response: e.target.value })}
                  placeholder="Leave blank to generate reply with Gemini AI"
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.use_ai}
                  onChange={(e) => setForm({ ...form, use_ai: e.target.checked })}
                />
                Use Gemini AI when predefined response is blank
              </label>
              <button
                className={`${buttonClass} w-full`}
                onClick={() => save.mutate()}
                disabled={!form.name.trim() || save.isPending}
              >
                {save.isPending ? "Creating…" : "Create rule"}
              </button>
            </div>
          </Card>

          <Card title="Configured rules">
            <div className="mb-4">
              <Field label="Sample message for rule testing">
                <input
                  className={inputClass}
                  value={testMsg}
                  onChange={(e) => setTestMsg(e.target.value)}
                  placeholder="e.g. Hi, how much is your pricing?"
                />
              </Field>
            </div>
            <div className="space-y-3">
              {rules.data?.map((r: any) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">{r.name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Trigger: <span className="font-semibold">{r.trigger_type}</span> · Keyword:{" "}
                        <span className="font-mono">{r.keyword || "any"}</span> · Channel:{" "}
                        <span className="font-semibold">{r.reply_channel}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50"
                        onClick={() => testRule.mutate(r.id)}
                        disabled={testRule.isPending}
                      >
                        <Play size={13} className="inline mr-1" />
                        Test
                      </button>
                      <button
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                          r.is_active
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-slate-200 text-slate-500"
                        }`}
                        onClick={() => toggle.mutate({ id: r.id, is_active: !r.is_active })}
                      >
                        <Power size={13} className="inline mr-1" />
                        {r.is_active ? "Active" : "Paused"}
                      </button>
                      <button
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                        onClick={() => {
                          if (confirm(`Delete rule "${r.name}"?`)) remove.mutate(r.id);
                        }}
                        aria-label="Delete rule"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  {testOutput && testOutput.ruleId === r.id && (
                    <p
                      className={`mt-3 rounded-xl p-2.5 text-xs ${
                        testOutput.isError
                          ? "bg-rose-50 text-rose-700"
                          : "bg-brand-50 text-brand-900"
                      }`}
                    >
                      {testOutput.text}
                    </p>
                  )}
                </div>
              ))}
              {!rules.isLoading && !rules.data?.length && (
                <p className="py-8 text-center text-sm text-slate-500">No automation rules yet.</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === "logs" && (
        <Card title="Execution history">
          {logs.data?.length ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.data.map((l: any) => (
                <div key={l.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-semibold">{l.action}</p>
                    <p className="text-xs text-slate-500">{l.detail}</p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        l.status === "failed"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {l.status}
                    </span>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {new Date(l.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">No automation activity recorded yet.</p>
          )}
        </Card>
      )}

      {tab === "comments" && (
        <Card title="Comment automation history (1 private reply per comment enforced)">
          {comments.data?.length ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {comments.data.map((c: any) => (
                <div key={c.id} className="py-3 text-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">@{c.commenterUsername || "user"}</p>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase">
                      {c.status}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{c.commentText}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Public reply: {c.publicReplySent ? "Sent" : "No"} · Private DM:{" "}
                    {c.privateReplySent ? "Sent" : "No"}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center">
              <MessageCircle className="mx-auto text-slate-300" size={36} />
              <p className="mt-3 text-sm text-slate-500">
                No Instagram comment webhook events received yet.
              </p>
            </div>
          )}
        </Card>
      )}
    </PageShell>
  );
}
