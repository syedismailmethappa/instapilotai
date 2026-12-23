import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bot,
  PowerOff,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import api from "../../services/api";
import {
  Badge,
  Button,
  ChartCard,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
  Tabs,
  Textarea,
  cn,
} from "../../components/ui";
import { useToast } from "../../components/ui/ToastContext";

type PlaygroundMsg = {
  id: string;
  role: "user" | "assistant" | "error";
  text: string;
  meta?: string;
};

const MODES = [
  {
    id: "suggest",
    title: "Suggest Mode",
    badge: "Default",
    description: "Drafts Gemini responses in the Inbox for manual team approval before sending.",
    icon: Sparkles,
  },
  {
    id: "auto",
    title: "Auto Mode",
    badge: "Autonomous",
    description: "Sends replies automatically to incoming Instagram DMs based on your rules and guardrails.",
    icon: Zap,
  },
  {
    id: "off",
    title: "Paused",
    badge: "Off",
    description: "Disables AI response generation across incoming messages while keeping settings saved.",
    icon: PowerOff,
  },
] as const;

export default function AISettingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading } = useQuery({
    queryKey: ["ai-settings"],
    queryFn: async () => (await api.get("/ai/settings/")).data,
  });

  const [section, setSection] = useState<"config" | "mode">("config");
  const [form, setForm] = useState<any>({});
  const [confirmAuto, setConfirmAuto] = useState(false);
  const [promptInput, setPromptInput] = useState("Hi! What are your shipping times and pricing?");
  const [messages, setMessages] = useState<PlaygroundMsg[]>([]);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const save = useMutation({
    mutationFn: (payload: any) =>
      api.patch("/ai/settings/", {
        ...payload,
        confirm_auto_mode:
          payload.automation_mode === "auto"
            ? confirmAuto || Boolean(data?.auto_mode_confirmed_at)
            : undefined,
      }),
    onSuccess: () => {
      toast({
        title: "AI settings saved",
        description: "Configuration persisted to PostgreSQL.",
        variant: "success",
      });
      qc.invalidateQueries({ queryKey: ["ai-settings"] });
      qc.invalidateQueries({ queryKey: ["analytics-overview"] });
    },
    onError: (ex: any) => {
      toast({
        title: "Unable to save AI settings",
        description: ex.response?.data?.detail || "Please review your settings and try again.",
        variant: "error",
      });
    },
  });

  const testGemini = useMutation({
    mutationFn: async (text: string) =>
      (await api.post("/ai/test/", { message: text })).data,
    onSuccess: (res) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          meta: `${res.model} · ${res.latency_ms}ms`,
        },
      ]);
    },
    onError: (ex: any) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "error",
          text: ex.response?.data?.detail || "Gemini API call failed.",
        },
      ]);
    },
  });

  const handleSendTest = () => {
    const trimmed = promptInput.trim();
    if (!trimmed || testGemini.isPending) return;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: trimmed },
    ]);
    setPromptInput("");
    testGemini.mutate(trimmed);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1320px] space-y-6"
    >
      <PageHeader
        title="AI Assistant"
        description="Configure Gemini response behavior, safety modes, and test replies in real time."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <Tabs
              layoutId="ai-settings-tabs"
              active={section}
              onChange={setSection}
              tabs={[
                { id: "config", label: "Configuration" },
                { id: "mode", label: "Automation Mode" },
              ]}
            />
            <Button
              onClick={() => save.mutate(form)}
              loading={save.isPending}
              disabled={isLoading}
            >
              <Save size={15} />
              Save settings
            </Button>
          </div>
        }
      />

      {data && !data.gemini_configured && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Gemini API key not detected</p>
            <p className="mt-1 text-xs leading-5">
              Add <code className="rounded bg-amber-100 px-1 font-mono dark:bg-amber-500/20">GEMINI_API_KEY</code> to your <strong>instapilot-api</strong> Render environment variables and redeploy to generate live AI replies.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-5">
          {isLoading ? (
            <ChartCard title="Loading AI settings">
              <LoadingSkeleton rows={6} />
            </ChartCard>
          ) : section === "config" ? (
            <>
              <div className="grid gap-5 md:grid-cols-2">
                <ChartCard
                  title="Business context"
                  subtitle="Background injected into every Gemini prompt."
                >
                  <div className="space-y-4">
                    <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                      <span>Business name</span>
                      <Input
                        className="mt-1.5"
                        value={form.business_name || ""}
                        onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                        placeholder="Your brand name"
                      />
                    </label>
                    <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                      <span>Description</span>
                      <Textarea
                        className="mt-1.5"
                        rows={5}
                        value={form.business_description || ""}
                        onChange={(e) => setForm({ ...form, business_description: e.target.value })}
                        placeholder="What you sell, who you serve, and what customers should know…"
                      />
                    </label>
                  </div>
                </ChartCard>

                <ChartCard
                  title="Model & response style"
                  subtitle="Balance speed, tone, and reply depth."
                >
                  <div className="space-y-3.5">
                    <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                      <span>Gemini model</span>
                      <Select
                        className="mt-1.5"
                        value={form.model || "gemini-2.5-flash"}
                        onChange={(e) => setForm({ ...form, model: e.target.value })}
                      >
                        <option value="gemini-2.5-flash">gemini-2.5-flash (Recommended)</option>
                        <option value="gemini-2.5-flash-lite">gemini-2.5-flash-lite (Fastest)</option>
                      </Select>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                        <span>Tone</span>
                        <Select
                          className="mt-1.5"
                          value={form.tone || "friendly"}
                          onChange={(e) => setForm({ ...form, tone: e.target.value })}
                        >
                          <option value="friendly">Friendly</option>
                          <option value="professional">Professional</option>
                          <option value="casual">Casual</option>
                          <option value="empathetic">Empathetic</option>
                        </Select>
                      </label>
                      <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                        <span>Reply length</span>
                        <Select
                          className="mt-1.5"
                          value={form.reply_length || "medium"}
                          onChange={(e) => setForm({ ...form, reply_length: e.target.value })}
                        >
                          <option value="short">Short</option>
                          <option value="medium">Medium</option>
                          <option value="detailed">Detailed</option>
                        </Select>
                      </label>
                    </div>
                    <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                      <span>Language</span>
                      <Input
                        className="mt-1.5"
                        value={form.language || "English"}
                        onChange={(e) => setForm({ ...form, language: e.target.value })}
                        placeholder="English"
                      />
                    </label>
                  </div>
                </ChartCard>
              </div>

              <ChartCard
                title="Prompts & guardrails"
                subtitle="Fine-tune persona, escalation guidance, and restricted topics."
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                    <span>Custom system prompt</span>
                    <Textarea
                      className="mt-1.5 font-mono text-xs"
                      rows={4}
                      value={form.system_prompt || ""}
                      onChange={(e) => setForm({ ...form, system_prompt: e.target.value })}
                      placeholder="Optional override for the assistant's core persona…"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                    <span>Custom instructions</span>
                    <Textarea
                      className="mt-1.5"
                      rows={4}
                      value={form.custom_instructions || ""}
                      onChange={(e) => setForm({ ...form, custom_instructions: e.target.value })}
                      placeholder="Add escalation rules and response guidelines…"
                    />
                  </label>
                </div>
                <label className="mt-4 block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                  <span>Restricted topics (comma-separated)</span>
                  <Input
                    className="mt-1.5"
                    value={form.restricted_topics || ""}
                    onChange={(e) => setForm({ ...form, restricted_topics: e.target.value })}
                    placeholder="refund disputes, legal advice, medical claims"
                  />
                </label>
              </ChartCard>
            </>
          ) : (
            <ChartCard
              title="Automation mode"
              subtitle="Choose whether AI drafts await approval or send automatically."
            >
              <div className="grid gap-3.5 md:grid-cols-3">
                {MODES.map((mode) => {
                  const Icon = mode.icon;
                  const active = (form.automation_mode || "suggest") === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setForm({ ...form, automation_mode: mode.id });
                        if (mode.id !== "auto") setConfirmAuto(false);
                      }}
                      className={cn(
                        "flex flex-col rounded-xl border p-4 text-left transition duration-150",
                        active
                          ? "border-[#6246EA] bg-[#F3F1FE]/70 ring-2 ring-[#6246EA]/15 dark:border-[#9B8AFB] dark:bg-[#6246EA]/15"
                          : "border-[#E9E8F1] hover:border-[#D4CCFB] dark:border-[#2C1F54] dark:hover:border-[#6246EA]/40",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "grid h-9 w-9 place-items-center rounded-lg",
                            active
                              ? "bg-[#6246EA] text-white"
                              : "bg-[#F3F2F8] text-[#4E4C63] dark:bg-[#191136] dark:text-[#C4C1D4]",
                          )}
                        >
                          <Icon size={17} />
                        </span>
                        <Badge
                          tone={
                            mode.id === "auto"
                              ? "warning"
                              : mode.id === "suggest"
                                ? "violet"
                                : "neutral"
                          }
                        >
                          {mode.badge}
                        </Badge>
                      </div>
                      <p className="mt-3.5 text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                        {mode.title}
                      </p>
                      <p className="mt-1.5 text-xs leading-5 text-[#8A7EB0] dark:text-[#A99EC9]">
                        {mode.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence>
                {form.automation_mode === "auto" && (
                  <motion.label
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mt-4 flex cursor-pointer items-start gap-2.5 overflow-hidden rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[#6246EA] focus:ring-[#6246EA]"
                      checked={confirmAuto || Boolean(data?.auto_mode_confirmed_at)}
                      onChange={(e) => setConfirmAuto(e.target.checked)}
                    />
                    <span>
                      I explicitly authorize MethaPilot AI to send automated replies through approved Meta Instagram APIs according to my rules and guardrails.
                    </span>
                  </motion.label>
                )}
              </AnimatePresence>

              <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#E9E8F1] bg-[#F7F7FB] p-3 text-xs leading-5 text-[#8A7EB0] dark:border-[#2C1F54] dark:bg-[#06040D] dark:text-[#A99EC9]">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-500" />
                <span>
                  Customer messages are screened for prompt injection and restricted topics before Gemini generation.
                </span>
              </div>
            </ChartCard>
          )}
        </div>

        {/* Live AI Playground */}
        <section className="surface-3d flex min-h-[500px] flex-col overflow-hidden rounded-xl border border-[#E9E8F1] bg-white dark:border-[#7C5CFF]/24 dark:bg-[#110B24]/86">
          <div className="flex items-center justify-between gap-2 border-b border-[#E9E8F1] px-4 py-3.5 dark:border-[#2C1F54]">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#6246EA] text-white">
                <Bot size={16} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                  Live AI Playground
                </p>
                <p className="truncate font-mono text-[10px] text-[#8A7EB0] dark:text-[#A99EC9]">
                  {form.model || "gemini-2.5-flash"} · {form.automation_mode || "suggest"}
                </p>
              </div>
            </div>
            {messages.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setMessages([])}>
                <RotateCcw size={13} />
                Reset
              </Button>
            )}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#F7F7FB]/60 p-4 dark:bg-[#06040D]/50">
            {messages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#F3F1FE] text-[#6246EA] dark:bg-[#6246EA]/15 dark:text-[#9B8AFB]">
                  <Sparkles size={19} />
                </span>
                <p className="mt-3 text-xs font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                  Simulate an Instagram DM
                </p>
                <p className="mt-1 max-w-[240px] text-[11px] leading-4 text-[#8A7EB0] dark:text-[#A99EC9]">
                  Send a sample customer question to preview how Gemini replies with your saved settings.
                </p>
              </div>
            )}

            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className={cn(
                    "flex",
                    m.role === "user" ? "justify-end" : "justify-start",
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-5",
                      m.role === "user"
                        ? "rounded-br-sm bg-[#6246EA] text-white"
                        : m.role === "error"
                          ? "rounded-bl-sm border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                          : "rounded-bl-sm border border-[#E9E8F1] bg-white text-[#17152C] shadow-sm dark:border-[#2C1F54] dark:bg-[#110B24] dark:text-[#F6F3FF]",
                    )}
                  >
                    <p className="whitespace-pre-wrap">{m.text}</p>
                    {m.meta && (
                      <p className="mt-1.5 font-mono text-[10px] text-[#8A7EB0] dark:text-[#A99EC9]">
                        {m.meta}
                      </p>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {testGemini.isPending && (
              <div className="flex justify-start">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-[#E9E8F1] bg-white px-3.5 py-2.5 text-xs text-[#8A7EB0] dark:border-[#2C1F54] dark:bg-[#110B24] dark:text-[#A99EC9]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#6246EA]" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#6246EA] [animation-delay:120ms]" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#6246EA] [animation-delay:240ms]" />
                  <span className="ml-1">Generating reply…</span>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendTest();
            }}
            className="flex items-center gap-2 border-t border-[#E9E8F1] p-3 dark:border-[#2C1F54]"
          >
            <Input
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="Ask as a customer…"
            />
            <Button
              type="submit"
              size="md"
              disabled={!promptInput.trim() || testGemini.isPending}
              loading={testGemini.isPending}
            >
              <Send size={14} />
              Send
            </Button>
          </form>
        </section>
      </div>
    </motion.div>
  );
}
