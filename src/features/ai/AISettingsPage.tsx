import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bot, CheckCircle2, Save, ShieldCheck, Sparkles } from "lucide-react";
import api from "../../services/api";
import PageShell, { Card, Field, inputClass, buttonClass } from "../../components/PageShell";

export default function AISettingsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["ai-settings"],
    queryFn: async () => (await api.get("/ai/settings/")).data,
  });

  const [form, setForm] = useState<any>({});
  const [confirmAuto, setConfirmAuto] = useState(false);
  const [testPrompt, setTestPrompt] = useState("Hi! What are your shipping times and pricing?");
  const [testResult, setTestResult] = useState<{ reply?: string; error?: string; meta?: string } | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const save = useMutation({
    mutationFn: (payload: any) =>
      api.patch("/ai/settings/", {
        ...payload,
        confirm_auto_mode: payload.automation_mode === "auto" ? confirmAuto || Boolean(data?.auto_mode_confirmed_at) : undefined,
      }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "AI settings saved to PostgreSQL." });
      qc.invalidateQueries({ queryKey: ["ai-settings"] });
      qc.invalidateQueries({ queryKey: ["analytics-overview"] });
    },
    onError: (ex: any) => {
      setFeedback({
        type: "error",
        text: ex.response?.data?.detail || "Unable to save AI settings.",
      });
    },
  });

  const testGemini = useMutation({
    mutationFn: async () => (await api.post("/ai/test/", { message: testPrompt })).data,
    onSuccess: (res) => {
      setTestResult({
        reply: res.reply,
        meta: `${res.model} · ${res.latency_ms}ms`,
      });
    },
    onError: (ex: any) => {
      setTestResult({
        error: ex.response?.data?.detail || "Gemini API call failed.",
      });
    },
  });

  return (
    <PageShell
      title="AI assistant (Gemini)"
      description="Configure Google Gemini reply behavior, business context, and Suggest vs. Auto safety modes."
      action={
        <button
          className={buttonClass}
          onClick={() => save.mutate(form)}
          disabled={save.isPending}
        >
          <Save size={16} />
          {save.isPending ? "Saving…" : "Save settings"}
        </button>
      }
    >
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${
            feedback.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.type === "error" ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {data && !data.gemini_configured && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Gemini API key not detected</p>
            <p className="mt-1">
              Add <code className="font-mono">GEMINI_API_KEY</code> to your <strong>instapilot-api</strong> Render environment variables and redeploy to generate live AI replies.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="grid gap-5 md:grid-cols-2">
          <Card title="Business context">
            <Field label="Business name">
              <input
                className={inputClass}
                value={form.business_name || ""}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                placeholder="Your brand name"
              />
            </Field>
            <div className="mt-4">
              <Field label="Description">
                <textarea
                  className={inputClass}
                  rows={5}
                  value={form.business_description || ""}
                  onChange={(e) => setForm({ ...form, business_description: e.target.value })}
                  placeholder="What you sell, who you serve, and what customers should know…"
                />
              </Field>
            </div>
          </Card>

          <Card title="Model & response style">
            <div className="space-y-3">
              <Field label="Gemini model">
                <select
                  className={inputClass}
                  value={form.model || "gemini-2.5-flash"}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Recommended)</option>
                  <option value="gemini-2.5-flash-lite">gemini-2.5-flash-lite (Fastest)</option>
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tone">
                  <select
                    className={inputClass}
                    value={form.tone || "friendly"}
                    onChange={(e) => setForm({ ...form, tone: e.target.value })}
                  >
                    <option value="friendly">Friendly</option>
                    <option value="professional">Professional</option>
                    <option value="casual">Casual</option>
                    <option value="empathetic">Empathetic</option>
                  </select>
                </Field>
                <Field label="Reply length">
                  <select
                    className={inputClass}
                    value={form.reply_length || "medium"}
                    onChange={(e) => setForm({ ...form, reply_length: e.target.value })}
                  >
                    <option value="short">Short</option>
                    <option value="medium">Medium</option>
                    <option value="detailed">Detailed</option>
                  </select>
                </Field>
              </div>
              <Field label="Language">
                <input
                  className={inputClass}
                  value={form.language || "English"}
                  onChange={(e) => setForm({ ...form, language: e.target.value })}
                  placeholder="English"
                />
              </Field>
              <Field label="Automation mode">
                <select
                  className={inputClass}
                  value={form.automation_mode || "suggest"}
                  onChange={(e) => {
                    const next = e.target.value;
                    setForm({ ...form, automation_mode: next });
                    if (next !== "auto") setConfirmAuto(false);
                  }}
                >
                  <option value="suggest">Suggest Mode — approve manually (Default)</option>
                  <option value="auto">Auto Mode — send automatically</option>
                  <option value="off">Off — disable AI replies</option>
                </select>
              </Field>
              {form.automation_mode === "auto" && (
                <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={confirmAuto || Boolean(data?.auto_mode_confirmed_at)}
                    onChange={(e) => setConfirmAuto(e.target.checked)}
                  />
                  <span>
                    I explicitly authorize InstaPilot AI to send automated replies through approved Meta Instagram APIs according to my rules and guardrails.
                  </span>
                </label>
              )}
            </div>
          </Card>

          <Card title="Prompts & guardrails" className="md:col-span-2">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Custom system prompt">
                <textarea
                  className={inputClass}
                  rows={4}
                  value={form.system_prompt || ""}
                  onChange={(e) => setForm({ ...form, system_prompt: e.target.value })}
                  placeholder="Optional override for the assistant's core persona…"
                />
              </Field>
              <Field label="Custom instructions">
                <textarea
                  className={inputClass}
                  rows={4}
                  value={form.custom_instructions || ""}
                  onChange={(e) => setForm({ ...form, custom_instructions: e.target.value })}
                  placeholder="Add escalation rules and response guidelines…"
                />
              </Field>
            </div>
            <div className="mt-4">
              <Field label="Restricted topics (comma-separated)">
                <input
                  className={inputClass}
                  value={form.restricted_topics || ""}
                  onChange={(e) => setForm({ ...form, restricted_topics: e.target.value })}
                  placeholder="refund disputes, legal advice, medical claims"
                />
              </Field>
            </div>
          </Card>
        </div>

        <Card title="Live Gemini test sandbox">
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-800">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-white">
                <Bot size={19} />
              </span>
              <div>
                <p className="text-sm font-bold">Google Gemini ({form.model || "gemini-2.5-flash"})</p>
                <p className="text-xs capitalize text-slate-500">
                  {form.automation_mode || "suggest"} mode
                </p>
              </div>
            </div>
            <Field label="Sample customer DM">
              <textarea
                className={inputClass}
                rows={3}
                value={testPrompt}
                onChange={(e) => setTestPrompt(e.target.value)}
              />
            </Field>
            <button
              className={`${buttonClass} w-full`}
              onClick={() => testGemini.mutate()}
              disabled={testGemini.isPending || !testPrompt.trim()}
            >
              <Sparkles size={16} />
              {testGemini.isPending ? "Generating…" : "Test Gemini Reply"}
            </button>
            {testResult?.reply && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm leading-6 text-slate-800">
                <p className="mb-1 text-xs font-bold uppercase text-emerald-700">
                  Live response ({testResult.meta})
                </p>
                <p>{testResult.reply}</p>
              </div>
            )}
            {testResult?.error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
                {testResult.error}
              </div>
            )}
            <div className="flex gap-2.5 text-xs text-slate-500">
              <ShieldCheck className="shrink-0 text-emerald-500" size={16} />
              <span>
                Customer messages are screened for prompt injection and restricted topics before Gemini generation.
              </span>
            </div>
          </div>
        </Card>
      </div>
      {isLoading && <p className="text-sm text-slate-500">Loading AI settings…</p>}
    </PageShell>
  );
}
