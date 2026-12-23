import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bot,
  CheckCircle2,
  GitBranch,
  MessageCircle,
  MessageSquareText,
  Minus,
  Play,
  Plus,
  Power,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Zap,
  AlertTriangle,
  History,
  SlidersHorizontal,
} from "lucide-react";
import api from "../../services/api";
import {
  Badge,
  Button,
  ChartCard,
  ConfirmationDialog,
  DataTable,
  EmptyState,
  IconButton,
  Input,
  LoadingSkeleton,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  StatusIndicator,
  Tabs,
  Textarea,
  cn,
} from "../../components/ui";
import { useToast } from "../../components/ui/ToastContext";

type RuleForm = {
  name: string;
  keyword: string;
  static_response: string;
  use_ai: boolean;
  is_active: boolean;
  trigger_type: string;
  match_mode: string;
  reply_channel: string;
  priority: number;
};

type FlowNodeId = "trigger" | "condition" | "action" | "delivery";

const DEFAULT_FORM: RuleForm = {
  name: "",
  keyword: "",
  static_response: "",
  use_ai: true,
  is_active: true,
  trigger_type: "keyword",
  match_mode: "contains",
  reply_channel: "dm",
  priority: 100,
};

const TRIGGER_LABELS: Record<string, string> = {
  keyword: "DM Keyword",
  dm_incoming: "Any Incoming DM",
  welcome: "Welcome Message",
  comment: "Instagram Comment",
};

const MATCH_LABELS: Record<string, string> = {
  contains: "Contains",
  exact: "Exact match",
  starts_with: "Starts with",
};

const CHANNEL_LABELS: Record<string, string> = {
  dm: "Instagram DM",
  comment_public: "Public comment reply",
  comment_private: "Private DM (1 per comment)",
  comment_both: "Public + Private DM",
};

export default function AutomationPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState<"builder" | "logs" | "comments">("builder");
  const [search, setSearch] = useState("");
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<FlowNodeId>("trigger");
  const [zoom, setZoom] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<RuleForm>(DEFAULT_FORM);
  const [draft, setDraft] = useState<RuleForm>(DEFAULT_FORM);
  const [dirty, setDirty] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [testMsg, setTestMsg] = useState("Hi, how much is your pricing?");
  const [testOutput, setTestOutput] = useState<{
    ruleId: string;
    matched?: boolean;
    text: string;
    isError?: boolean;
  } | null>(null);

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

  const ruleList: any[] = Array.isArray(rules.data) ? rules.data : [];
  const filteredRules = ruleList.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      String(r.name || "").toLowerCase().includes(q) ||
      String(r.keyword || "").toLowerCase().includes(q) ||
      String(r.trigger_type || "").toLowerCase().includes(q)
    );
  });

  const activeRule = ruleList.find((r) => r.id === selectedRuleId) || ruleList[0] || null;

  useEffect(() => {
    if (!selectedRuleId && ruleList.length > 0) {
      setSelectedRuleId(ruleList[0].id);
    } else if (selectedRuleId && ruleList.length > 0 && !ruleList.some((r) => r.id === selectedRuleId)) {
      setSelectedRuleId(ruleList[0].id);
    }
  }, [ruleList, selectedRuleId]);

  useEffect(() => {
    if (!activeRule) return;
    setDraft({
      name: activeRule.name || "",
      keyword: activeRule.keyword || "",
      static_response: activeRule.static_response || "",
      use_ai: Boolean(activeRule.use_ai),
      is_active: Boolean(activeRule.is_active),
      trigger_type: activeRule.trigger_type || "keyword",
      match_mode: activeRule.match_mode || "contains",
      reply_channel: activeRule.reply_channel || "dm",
      priority: Number(activeRule.priority ?? 100),
    });
    setDirty(false);
  }, [activeRule?.id, activeRule?.updated_at, activeRule?.is_active]);

  const updateDraft = (patch: Partial<RuleForm>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const createRule = useMutation({
    mutationFn: async () => (await api.post("/automation/rules/", createForm)).data,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["rules"] });
      setCreateOpen(false);
      setCreateForm(DEFAULT_FORM);
      if (created?.id) setSelectedRuleId(created.id);
      toast({ title: "Automation rule created", description: created?.name, variant: "success" });
    },
    onError: (ex: any) => {
      toast({
        title: "Could not create rule",
        description: ex.response?.data?.detail || "Please check your rule configuration.",
        variant: "error",
      });
    },
  });

  const saveRule = useMutation({
    mutationFn: async () =>
      (await api.patch(`/automation/rules/${activeRule.id}/`, draft)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rules"] });
      setDirty(false);
      toast({ title: "Rule saved", description: draft.name, variant: "success" });
    },
    onError: (ex: any) => {
      toast({
        title: "Failed to save rule",
        description: ex.response?.data?.detail || "Please try again.",
        variant: "error",
      });
    },
  });

  const toggleRule = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      api.patch(`/automation/rules/${id}/`, { is_active }),
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: ["rules"] });
      toast({
        title: vars.is_active ? "Rule activated" : "Rule paused",
        variant: vars.is_active ? "success" : "info",
      });
    },
    onError: (ex: any) => {
      toast({
        title: "Failed to update status",
        description: ex.response?.data?.detail || "Please try again.",
        variant: "error",
      });
    },
  });

  const removeRule = useMutation({
    mutationFn: (id: string) => api.delete(`/automation/rules/${id}/`),
    onSuccess: () => {
      const deletedName = deleteTarget?.name;
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ["rules"] });
      toast({ title: "Rule deleted", description: deletedName, variant: "success" });
    },
    onError: (ex: any) => {
      toast({
        title: "Failed to delete rule",
        description: ex.response?.data?.detail || "Please try again.",
        variant: "error",
      });
    },
  });

  const testRule = useMutation({
    mutationFn: async (id: string) =>
      (await api.post(`/automation/rules/${id}/test/`, { message: testMsg || "price please" })).data,
    onSuccess: (res, id) => {
      setTestOutput({
        ruleId: id,
        matched: Boolean(res.matched),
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

  const keywordsPreview = (draft.keyword || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);

  const flowNodes: {
    id: FlowNodeId;
    label: string;
    eyebrow: string;
    summary: string;
    icon: typeof Zap;
    accent: string;
    iconBg: string;
  }[] = [
    {
      id: "trigger",
      eyebrow: "Trigger",
      label: TRIGGER_LABELS[draft.trigger_type] || draft.trigger_type,
      summary:
        draft.trigger_type === "comment"
          ? "Listens for new Instagram comment webhooks"
          : draft.trigger_type === "welcome"
            ? "Runs on first-time customer messages"
            : "Listens for incoming Instagram DM webhooks",
      icon: draft.trigger_type === "comment" ? MessageCircle : Zap,
      accent: "border-[#6246EA]/40",
      iconBg: "bg-[#F3F1FE] text-[#6246EA] dark:bg-[#6246EA]/20 dark:text-[#9B8AFB]",
    },
    {
      id: "condition",
      eyebrow: "Condition",
      label: MATCH_LABELS[draft.match_mode] || draft.match_mode,
      summary: keywordsPreview.length
        ? `Matches: ${keywordsPreview.slice(0, 3).join(", ")}${keywordsPreview.length > 3 ? ` +${keywordsPreview.length - 3}` : ""}`
        : "Matches any incoming text (no keyword filter)",
      icon: GitBranch,
      accent: "border-sky-400/50",
      iconBg: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
    },
    {
      id: "action",
      eyebrow: "Action",
      label: draft.static_response.trim()
        ? "Predefined Reply"
        : draft.use_ai
          ? "Gemini AI Response"
          : "No Reply Body",
      summary: draft.static_response.trim()
        ? draft.static_response.trim().slice(0, 68)
        : draft.use_ai
          ? "Uses brand prompt, knowledge base & context"
          : "Add static text or enable Gemini AI",
      icon: draft.static_response.trim() ? MessageSquareText : Bot,
      accent: "border-emerald-400/50",
      iconBg: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
    },
    {
      id: "delivery",
      eyebrow: "Delivery & Log",
      label: CHANNEL_LABELS[draft.reply_channel] || draft.reply_channel,
      summary:
        draft.trigger_type === "comment"
          ? "Enforces 1 private DM per comment + logs result"
          : `Priority ${draft.priority} · Respects Suggest / Auto safety mode`,
      icon: Send,
      accent: "border-amber-400/50",
      iconBg: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
    },
  ];

  const logRows: any[] = Array.isArray(logs.data) ? logs.data : [];
  const commentRows: any[] = Array.isArray(comments.data) ? comments.data : [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1400px] space-y-6"
    >
      <PageHeader
        title="Automation Studio"
        description="Inspect, configure, and test DM and comment automation rules powered by your Django rule engine."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <Tabs
              layoutId="automation-tabs"
              active={tab}
              onChange={setTab}
              tabs={[
                { id: "builder", label: "Visual Builder", count: ruleList.length },
                { id: "logs", label: "Execution Logs", count: logRows.length },
                { id: "comments", label: "Comment History", count: commentRows.length },
              ]}
            />
            <Button onClick={() => setCreateOpen(true)}>
              <Plus size={15} />
              New Rule
            </Button>
          </div>
        }
      />

      {tab === "builder" && (
        <div className="grid gap-4 xl:grid-cols-[270px_minmax(0,1fr)_330px]">
          {/* Left sidebar: Rule list */}
          <aside className="surface-3d flex flex-col rounded-xl border border-[#E9E8F1] bg-white dark:border-[#7C5CFF]/22 dark:bg-[#110B24]/86">
            <div className="border-b border-[#E9E8F1] p-3.5 dark:border-[#2C1F54]">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Filter rules…"
              />
            </div>
            <div className="max-h-[600px] flex-1 space-y-1.5 overflow-y-auto p-2.5">
              {rules.isLoading && <LoadingSkeleton rows={4} className="p-1" />}
              {!rules.isLoading && filteredRules.length === 0 && (
                <div className="px-3 py-10 text-center">
                  <p className="text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                    {ruleList.length ? "No matching rules" : "No rules yet"}
                  </p>
                  <p className="mt-1 text-[11px] text-[#8A7EB0] dark:text-[#A99EC9]">
                    {ruleList.length ? "Try another keyword." : "Create your first rule to visualize its flow."}
                  </p>
                </div>
              )}
              {filteredRules.map((r) => {
                const isSelected = activeRule?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setSelectedRuleId(r.id);
                      setTestOutput(null);
                    }}
                    className={cn(
                      "w-full rounded-lg border p-3 text-left transition duration-150",
                      isSelected
                        ? "border-[#6246EA]/40 bg-[#F3F1FE]/75 dark:border-[#6246EA]/50 dark:bg-[#6246EA]/15"
                        : "border-transparent hover:border-[#E9E8F1] hover:bg-[#F7F7FB] dark:hover:border-[#2C1F54] dark:hover:bg-[#191136]",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                        {r.name}
                      </p>
                      <span
                        className={cn(
                          "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                          r.is_active ? "bg-emerald-500" : "bg-[#9896AA]",
                        )}
                        title={r.is_active ? "Active" : "Paused"}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone={r.trigger_type === "comment" ? "info" : "violet"}>
                        {TRIGGER_LABELS[r.trigger_type] || r.trigger_type}
                      </Badge>
                      {r.keyword && (
                        <span className="truncate font-mono text-[10px] text-[#8A7EB0] dark:text-[#A99EC9]">
                          {r.keyword}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Center: Dotted Visual Flow Canvas */}
          <section className="surface-3d flex min-h-[560px] flex-col overflow-hidden rounded-xl border border-[#E9E8F1] bg-white dark:border-[#7C5CFF]/22 dark:bg-[#110B24]/84">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9E8F1] px-4 py-3 dark:border-[#2C1F54]">
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="truncate text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                  {activeRule ? activeRule.name : "Workflow Canvas"}
                </h2>
                {activeRule && (
                  <StatusIndicator
                    tone={draft.is_active ? "success" : "neutral"}
                    label={draft.is_active ? "Active" : "Paused"}
                  />
                )}
              </div>
              <div className="flex items-center gap-1">
                <IconButton
                  label="Zoom out"
                  size="sm"
                  onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.1).toFixed(2)))}
                >
                  <Minus size={14} />
                </IconButton>
                <span className="w-11 text-center font-mono text-[11px] tabular-nums text-[#8A7EB0] dark:text-[#A99EC9]">
                  {Math.round(zoom * 100)}%
                </span>
                <IconButton
                  label="Zoom in"
                  size="sm"
                  onClick={() => setZoom((z) => Math.min(1.2, +(z + 0.1).toFixed(2)))}
                >
                  <Plus size={14} />
                </IconButton>
                <IconButton label="Reset zoom" size="sm" onClick={() => setZoom(1)}>
                  <RotateCcw size={13} />
                </IconButton>
              </div>
            </div>

            {activeRule ? (
              <div className="canvas-dots relative flex flex-1 flex-col items-center justify-center overflow-auto p-8">
                <div
                  className="flex flex-col items-center transition-transform duration-150"
                  style={{ transform: `scale(${zoom})`, transformOrigin: "top center" }}
                >
                  {flowNodes.map((node, index) => {
                    const Icon = node.icon;
                    const isSelected = selectedNode === node.id;
                    return (
                      <div key={node.id} className="flex flex-col items-center">
                        <motion.button
                          type="button"
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.99 }}
                          onClick={() => setSelectedNode(node.id)}
                          className={cn(
                            "surface-3d w-[310px] max-w-[calc(100vw-4rem)] rounded-xl border bg-white p-4 text-left transition dark:bg-[#150E2D]/94",
                            isSelected
                              ? "border-[#6246EA] ring-2 ring-[#6246EA]/20"
                              : `border-[#E9E8F1] hover:border-[#D4CCFB] dark:border-[#2C1F54] dark:hover:border-[#6246EA]/40 ${node.accent}`,
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <span
                              className={cn(
                                "grid h-9 w-9 shrink-0 place-items-center rounded-lg",
                                node.iconBg,
                              )}
                            >
                              <Icon size={17} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7EB0] dark:text-[#A99EC9]">
                                {node.eyebrow}
                              </p>
                              <p className="mt-0.5 truncate text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                                {node.label}
                              </p>
                              <p className="mt-1 line-clamp-2 text-xs leading-4 text-[#8A7EB0] dark:text-[#A99EC9]">
                                {node.summary}
                              </p>
                            </div>
                          </div>
                        </motion.button>

                        {index < flowNodes.length - 1 && (
                          <svg
                            width="24"
                            height="40"
                            viewBox="0 0 24 40"
                            className="shrink-0 text-[#9B8AFB]"
                            aria-hidden="true"
                          >
                            <line
                              x1="12"
                              y1="0"
                              x2="12"
                              y2="34"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeDasharray="4 4"
                              className={draft.is_active ? "animate-flow-dash" : ""}
                            />
                            <polygon points="8,32 16,32 12,39" fill="currentColor" />
                          </svg>
                        )}
                      </div>
                    );
                  })}
                </div>

                <p className="mt-8 max-w-md text-center text-[11px] leading-4 text-[#8A7EB0] dark:text-[#A99EC9]">
                  Visualizes the sequential execution path stored in your Django rule engine. Custom multi-branch node graphs are not persisted by the current backend API.
                </p>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center p-8">
                <EmptyState
                  icon={GitBranch}
                  title="No automation rule selected"
                  description="Create a DM keyword or Instagram comment rule to visualize and test its execution flow."
                  action={
                    <Button onClick={() => setCreateOpen(true)}>
                      <Plus size={15} />
                      Create first rule
                    </Button>
                  }
                />
              </div>
            )}
          </section>

          {/* Right Inspector Panel */}
          <aside className="surface-3d flex flex-col rounded-xl border border-[#E9E8F1] bg-white dark:border-[#7C5CFF]/22 dark:bg-[#110B24]/86">
            <div className="flex items-center justify-between gap-2 border-b border-[#E9E8F1] px-4 py-3 dark:border-[#2C1F54]">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={15} className="text-[#6246EA] dark:text-[#9B8AFB]" />
                <h2 className="text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                  Node Inspector
                </h2>
              </div>
              {activeRule && (
                <Badge tone="neutral" className="capitalize">
                  {selectedNode}
                </Badge>
              )}
            </div>

            {activeRule ? (
              <div className="flex flex-1 flex-col justify-between gap-5 p-4">
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() =>
                        toggleRule.mutate({ id: activeRule.id, is_active: !activeRule.is_active })
                      }
                      loading={toggleRule.isPending}
                    >
                      <Power size={13} />
                      {activeRule.is_active ? "Pause rule" : "Activate rule"}
                    </Button>
                    <IconButton
                      variant="ghost"
                      size="sm"
                      label="Delete rule"
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/15"
                      onClick={() => setDeleteTarget({ id: activeRule.id, name: activeRule.name })}
                    >
                      <Trash2 size={15} />
                    </IconButton>
                  </div>

                  <div className="space-y-3 border-t border-[#E9E8F1] pt-4 dark:border-[#2C1F54]">
                    <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                      <span>Rule name</span>
                      <Input
                        className="mt-1.5"
                        value={draft.name}
                        onChange={(e) => updateDraft({ name: e.target.value })}
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                        <span>Trigger</span>
                        <Select
                          className="mt-1.5"
                          value={draft.trigger_type}
                          onChange={(e) => {
                            const tt = e.target.value;
                            updateDraft({
                              trigger_type: tt,
                              reply_channel: tt === "comment" ? "comment_both" : "dm",
                            });
                          }}
                        >
                          <option value="keyword">DM Keyword</option>
                          <option value="dm_incoming">Any DM</option>
                          <option value="welcome">Welcome</option>
                          <option value="comment">Comment</option>
                        </Select>
                      </label>

                      <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                        <span>Match mode</span>
                        <Select
                          className="mt-1.5"
                          value={draft.match_mode}
                          onChange={(e) => updateDraft({ match_mode: e.target.value })}
                        >
                          <option value="contains">Contains</option>
                          <option value="exact">Exact</option>
                          <option value="starts_with">Starts with</option>
                        </Select>
                      </label>
                    </div>

                    {draft.trigger_type === "comment" && (
                      <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                        <span>Comment reply channel</span>
                        <Select
                          className="mt-1.5"
                          value={draft.reply_channel}
                          onChange={(e) => updateDraft({ reply_channel: e.target.value })}
                        >
                          <option value="comment_public">Public reply</option>
                          <option value="comment_private">Private DM (1 per comment)</option>
                          <option value="comment_both">Public + Private DM</option>
                        </Select>
                      </label>
                    )}

                    <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                      <span>Keywords (comma-separated)</span>
                      <Input
                        className="mt-1.5 font-mono text-xs"
                        value={draft.keyword}
                        onChange={(e) => updateDraft({ keyword: e.target.value })}
                        placeholder="price, cost, link"
                      />
                    </label>

                    <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
                      <span>Predefined reply (optional)</span>
                      <Textarea
                        className="mt-1.5"
                        rows={3}
                        value={draft.static_response}
                        onChange={(e) => updateDraft({ static_response: e.target.value })}
                        placeholder="Leave blank to generate reply with Gemini AI"
                      />
                    </label>

                    <div className="flex items-center justify-between gap-3">
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-[#4E4C63] dark:text-[#C4C1D4]">
                        <input
                          type="checkbox"
                          checked={draft.use_ai}
                          onChange={(e) => updateDraft({ use_ai: e.target.checked })}
                          className="h-4 w-4 rounded border-[#D8D6E6] text-[#6246EA] focus:ring-[#6246EA]"
                        />
                        Fallback to Gemini AI
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-[#8A7EB0] dark:text-[#A99EC9]">
                        Priority
                        <Input
                          type="number"
                          className="w-16 px-2 py-1 text-center font-mono text-xs tabular-nums"
                          value={draft.priority}
                          onChange={(e) => updateDraft({ priority: Number(e.target.value) || 0 })}
                        />
                      </label>
                    </div>

                    <Button
                      className="w-full"
                      disabled={!dirty || !draft.name.trim()}
                      loading={saveRule.isPending}
                      onClick={() => saveRule.mutate()}
                    >
                      <Save size={14} />
                      Save changes
                    </Button>
                  </div>

                  {/* Rule test runner */}
                  <div className="space-y-2.5 border-t border-[#E9E8F1] pt-4 dark:border-[#2C1F54]">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                      <Sparkles size={13} className="text-[#6246EA] dark:text-[#9B8AFB]" />
                      Test rule match
                    </p>
                    <Input
                      value={testMsg}
                      onChange={(e) => setTestMsg(e.target.value)}
                      placeholder="Sample customer DM…"
                    />
                    <Button
                      variant="subtle"
                      size="sm"
                      className="w-full"
                      loading={testRule.isPending}
                      onClick={() => testRule.mutate(activeRule.id)}
                    >
                      <Play size={13} />
                      Run test
                    </Button>
                    <AnimatePresence mode="wait">
                      {testOutput && testOutput.ruleId === activeRule.id && (
                        <motion.div
                          key={testOutput.text}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className={cn(
                            "flex items-start gap-2 rounded-lg border p-2.5 text-xs leading-5",
                            testOutput.isError
                              ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                              : testOutput.matched
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                                : "border-[#E9E8F1] bg-[#F7F7FB] text-[#4E4C63] dark:border-[#2C1F54] dark:bg-[#191136] dark:text-[#C4C1D4]",
                          )}
                        >
                          {testOutput.isError ? (
                            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                          ) : (
                            <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                          )}
                          <span>{testOutput.text}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-[#8A7EB0] dark:text-[#A99EC9]">
                Select or create a rule to inspect and edit its settings.
              </div>
            )}
          </aside>
        </div>
      )}

      {tab === "logs" && (
        <ChartCard
          title="Execution logs"
          subtitle="Recent rule evaluations, AI generation actions, and webhook deliveries."
        >
          {logs.isLoading ? (
            <LoadingSkeleton rows={5} />
          ) : (
            <DataTable
              rows={logRows}
              columns={[
                {
                  key: "action",
                  header: "Action",
                  render: (l: any) => (
                    <span className="font-medium text-[#17152C] dark:text-[#F6F3FF]">
                      {l.action}
                    </span>
                  ),
                },
                {
                  key: "detail",
                  header: "Detail",
                  render: (l: any) => (
                    <span className="text-xs text-[#8A7EB0] dark:text-[#A99EC9]">{l.detail}</span>
                  ),
                },
                {
                  key: "status",
                  header: "Status",
                  render: (l: any) => (
                    <Badge
                      tone={
                        l.status === "failed"
                          ? "error"
                          : l.status === "skipped"
                            ? "warning"
                            : "success"
                      }
                      className="uppercase"
                    >
                      {l.status}
                    </Badge>
                  ),
                },
                {
                  key: "created_at",
                  header: "Timestamp",
                  align: "right",
                  render: (l: any) => (
                    <span className="font-mono text-xs tabular-nums text-[#8A7EB0] dark:text-[#A99EC9]">
                      {l.created_at ? new Date(l.created_at).toLocaleString() : "—"}
                    </span>
                  ),
                },
              ]}
              empty={
                <EmptyState
                  icon={History}
                  title="No execution logs yet"
                  description="Trigger a rule test or receive an incoming Instagram DM to view automation activity here."
                />
              }
            />
          )}
        </ChartCard>
      )}

      {tab === "comments" && (
        <ChartCard
          title="Comment automation history"
          subtitle="Instagram enforces a maximum of 1 private DM reply per comment."
        >
          {comments.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : commentRows.length ? (
            <div className="divide-y divide-[#E9E8F1] dark:divide-[#2C1F54]">
              {commentRows.map((c: any) => (
                <div key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                        @{c.commenterUsername || "user"}
                      </p>
                      <Badge tone={c.status === "failed" ? "error" : "neutral"} className="uppercase">
                        {c.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-[#4E4C63] dark:text-[#C4C1D4]">
                      {c.commentText}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={c.publicReplySent ? "success" : "neutral"}>
                      Public: {c.publicReplySent ? "Sent" : "No"}
                    </Badge>
                    <Badge tone={c.privateReplySent ? "violet" : "neutral"}>
                      Private DM: {c.privateReplySent ? "Sent" : "No"}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={MessageCircle}
              title="No comment events yet"
              description="Incoming Instagram comment webhook events and automated public/private replies will appear here."
            />
          )}
        </ChartCard>
      )}

      {/* Create Rule Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create automation rule"
        description="Define a trigger, match keywords, and optional static reply."
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={createRule.isPending}
              disabled={!createForm.name.trim()}
              onClick={() => createRule.mutate()}
            >
              Create rule
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
            <span>Rule name</span>
            <Input
              className="mt-1.5"
              value={createForm.name}
              onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
              placeholder="Pricing Inquiry Auto-Reply"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
              <span>Trigger</span>
              <Select
                className="mt-1.5"
                value={createForm.trigger_type}
                onChange={(e) => {
                  const tt = e.target.value;
                  setCreateForm({
                    ...createForm,
                    trigger_type: tt,
                    reply_channel: tt === "comment" ? "comment_both" : "dm",
                  });
                }}
              >
                <option value="keyword">DM Keyword</option>
                <option value="dm_incoming">Any Incoming DM</option>
                <option value="welcome">Welcome Message</option>
                <option value="comment">Instagram Comment</option>
              </Select>
            </label>
            <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
              <span>Match mode</span>
              <Select
                className="mt-1.5"
                value={createForm.match_mode}
                onChange={(e) => setCreateForm({ ...createForm, match_mode: e.target.value })}
              >
                <option value="contains">Contains</option>
                <option value="exact">Exact</option>
                <option value="starts_with">Starts with</option>
              </Select>
            </label>
          </div>
          {createForm.trigger_type === "comment" && (
            <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
              <span>Comment reply channel</span>
              <Select
                className="mt-1.5"
                value={createForm.reply_channel}
                onChange={(e) => setCreateForm({ ...createForm, reply_channel: e.target.value })}
              >
                <option value="comment_public">Public reply</option>
                <option value="comment_private">Private DM (1 per comment)</option>
                <option value="comment_both">Public + Private DM</option>
              </Select>
            </label>
          )}
          <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
            <span>Keywords (comma-separated)</span>
            <Input
              className="mt-1.5 font-mono text-xs"
              value={createForm.keyword}
              onChange={(e) => setCreateForm({ ...createForm, keyword: e.target.value })}
              placeholder="price, cost, link"
            />
          </label>
          <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
            <span>Predefined response (optional)</span>
            <Textarea
              className="mt-1.5"
              rows={3}
              value={createForm.static_response}
              onChange={(e) => setCreateForm({ ...createForm, static_response: e.target.value })}
              placeholder="Leave blank to generate reply with Gemini AI"
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#4E4C63] dark:text-[#C4C1D4]">
            <input
              type="checkbox"
              checked={createForm.use_ai}
              onChange={(e) => setCreateForm({ ...createForm, use_ai: e.target.checked })}
              className="h-4 w-4 rounded border-[#D8D6E6] text-[#6246EA] focus:ring-[#6246EA]"
            />
            Use Gemini AI when predefined response is blank
          </label>
        </div>
      </Modal>

      {/* Delete Rule Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && removeRule.mutate(deleteTarget.id)}
        title="Delete automation rule"
        description={`Are you sure you want to delete "${deleteTarget?.name || ""}"? This cannot be undone.`}
        confirmLabel="Delete rule"
        loading={removeRule.isPending}
      />
    </motion.div>
  );
}
