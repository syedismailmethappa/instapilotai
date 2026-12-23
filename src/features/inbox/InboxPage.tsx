import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  CheckCircle2,
  ChevronLeft,
  Inbox,
  Info,
  RefreshCw,
  Send,
  Sparkles,
  UserRoundCheck,
} from "lucide-react";
import api from "../../services/api";
import { useToast } from "../../components/ui/ToastContext";
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  IconButton,
  LoadingSkeleton,
  PageHeader,
  SearchInput,
  StatusIndicator,
  cn,
  controlBaseClass,
} from "../../components/ui";

export default function InboxPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selected, setSelected] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [search, setSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [showInfoPanel, setShowInfoPanel] = useState(true);

  const conversations = useQuery({
    queryKey: ["conversations", search, unreadOnly],
    queryFn: async () =>
      (
        await api.get("/conversations/", {
          params: { search: search || undefined, unread: unreadOnly || undefined },
        })
      ).data.results || [],
  });

  const messages = useQuery({
    queryKey: ["messages", selected],
    queryFn: async () =>
      selected
        ? (await api.get(`/conversations/${selected}/messages/`)).data.results || []
        : [],
    enabled: !!selected,
  });

  const igAccounts = useQuery({
    queryKey: ["instagram-accounts"],
    queryFn: async () => (await api.get("/instagram/accounts/")).data || [],
  });

  const send = useMutation({
    mutationFn: (text: string) =>
      api.post(`/conversations/${selected}/messages/`, { body: text }),
    onSuccess: (res) => {
      setBody("");
      const status = res.data?.delivery_status;
      toast({
        variant: "success",
        title: status === "delivered" ? "Reply delivered" : "Reply saved",
        description:
          status === "delivered"
            ? "Sent via Meta Instagram Messaging API."
            : "Saved in PostgreSQL. Connect an Instagram account for live delivery.",
      });
      qc.invalidateQueries({ queryKey: ["messages", selected] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (ex: any) => {
      toast({
        variant: "error",
        title: "Failed to send message",
        description: ex.response?.data?.detail || "Please try again.",
      });
    },
  });

  const suggest = useMutation({
    mutationFn: () => api.post(`/conversations/${selected}/suggest/`, {}),
    onSuccess: (res) => {
      setBody(res.data?.suggestion || "");
      toast({ variant: "info", title: "Gemini reply drafted", description: "Review or edit before sending." });
      qc.invalidateQueries({ queryKey: ["messages", selected] });
    },
    onError: (ex: any) => {
      toast({
        variant: "error",
        title: "Suggestion unavailable",
        description: ex.response?.data?.detail || "Unable to generate Gemini reply.",
      });
    },
  });

  const approveSuggestion = useMutation({
    mutationFn: async (msg: any) => {
      await api.post(`/conversations/${selected}/suggestions/${msg.id}/approve/`, {});
      await api.post(`/conversations/${selected}/messages/`, { body: msg.body });
    },
    onSuccess: () => {
      toast({ variant: "success", title: "Suggestion approved & sent" });
      qc.invalidateQueries({ queryKey: ["messages", selected] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (ex: any) => {
      toast({
        variant: "error",
        title: "Approval failed",
        description: ex.response?.data?.detail || "Unable to send approved suggestion.",
      });
    },
  });

  const takeover = useMutation({
    mutationFn: (resume: boolean) =>
      api.post(`/conversations/${selected}/takeover/`, { resume }),
    onSuccess: (_res, resume) => {
      toast({
        variant: "info",
        title: resume ? "AI automation resumed" : "Human takeover enabled",
      });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    },
  });

  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/conversations/${id}/mark-read/`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["conversations"] }),
  });

  const updateStatus = useMutation({
    mutationFn: (status: "open" | "resolved") =>
      api.patch(`/conversations/${selected}/`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["conversations"] }),
  });

  const syncDms = useMutation({
    mutationFn: async () => {
      const connected = (igAccounts.data || []).filter((a: any) => a.status === "connected");
      if (!connected.length) {
        return { conversations_synced: 0, messages_created: 0, auto_replies_triggered: 0, no_account: true, errors: [] as string[] };
      }
      let totalConvs = 0;
      let totalMsgs = 0;
      let totalAuto = 0;
      const errors: string[] = [];
      for (const acc of connected) {
        try {
          const res = (await api.post(`/instagram/accounts/${acc.id}/sync-messages/`, {})).data;
          totalConvs += res?.conversations_synced || 0;
          totalMsgs += res?.messages_created || 0;
          totalAuto += res?.auto_replies_triggered || 0;
        } catch (err: any) {
          const data = err?.response?.data || {};
          const detail = data.detail || "Unable to sync DMs from Meta Graph API.";
          const hint = data.hint ? ` ${data.hint}` : "";
          const label = acc.username ? `@${acc.username}` : acc.ig_user_id || "Account";
          errors.push(`${label}: ${detail}${hint}`);
        }
      }
      if (errors.length === connected.length) throw new Error(errors.join(" | "));
      return { conversations_synced: totalConvs, messages_created: totalMsgs, auto_replies_triggered: totalAuto, no_account: false, errors };
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["conversations"] });
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
      if (selected) qc.invalidateQueries({ queryKey: ["messages", selected] });
      if (res.no_account) {
        toast({ variant: "info", title: "Inbox refreshed", description: "Connect an Instagram account to sync live DMs." });
        return;
      }
      toast({
        variant: res.errors.length ? "warning" : "success",
        title: `Synced ${res.conversations_synced} conversation(s)`,
        description: `${res.messages_created} new message(s) · ${res.auto_replies_triggered} AI reply(ies) triggered.${res.errors.length ? ` Issues: ${res.errors.join(" | ")}` : ""}`,
      });
    },
    onError: (ex: any) => {
      const data = ex?.response?.data;
      toast({
        variant: "error",
        title: "DM sync failed",
        description: data?.detail ? `${data.detail}${data.hint ? ` ${data.hint}` : ""}` : ex?.message || "Unable to sync DMs.",
      });
    },
  });

  const selectedConversation = conversations.data?.find((c: any) => c.id === selected);
  const conversationName =
    selectedConversation?.customer_display_name ||
    selectedConversation?.customer_external_id ||
    "Conversation";

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <PageHeader
        title="Inbox"
        description="Unified three-column Instagram messaging workspace with Gemini AI drafting and human handover."
        action={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={syncDms.isPending}
              onClick={() => syncDms.mutate()}
            >
              {!syncDms.isPending && <RefreshCw size={14} />}
              {syncDms.isPending ? "Syncing…" : "Sync DMs"}
            </Button>
            {selectedConversation && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    updateStatus.mutate(selectedConversation.status === "resolved" ? "open" : "resolved")
                  }
                >
                  <CheckCircle2 size={14} />
                  {selectedConversation.status === "resolved" ? "Reopen" : "Resolve"}
                </Button>
                <Button
                  variant={selectedConversation.ai_takeover_paused ? "subtle" : "secondary"}
                  size="sm"
                  onClick={() => takeover.mutate(Boolean(selectedConversation.ai_takeover_paused))}
                >
                  <UserRoundCheck size={14} />
                  {selectedConversation.ai_takeover_paused ? "Resume AI" : "Human takeover"}
                </Button>
                <IconButton
                  label="Toggle customer details"
                  variant="secondary"
                  size="sm"
                  className="hidden xl:inline-flex"
                  onClick={() => setShowInfoPanel((prev) => !prev)}
                >
                  <Info size={15} />
                </IconButton>
              </>
            )}
          </>
        }
      />

      <div
        className={cn(
          "surface-3d grid min-h-[68vh] overflow-hidden rounded-2xl border border-[#E9E8F1] bg-white dark:border-[#7C5CFF]/25 dark:bg-[#110B24]/86 lg:h-[calc(100vh-220px)] lg:min-h-[560px]",
          selected && showInfoPanel
            ? "lg:grid-cols-[310px_minmax(0,1fr)] xl:grid-cols-[310px_minmax(0,1fr)_280px]"
            : "lg:grid-cols-[310px_minmax(0,1fr)]",
        )}
      >
        {/* LEFT: Conversation List */}
        <aside
          className={cn(
            "min-h-0 flex-col border-b border-[#E9E8F1] lg:flex lg:border-b-0 lg:border-r dark:border-[#2C1F54]",
            selected ? "hidden" : "flex",
          )}
        >
          <div className="space-y-2.5 border-b border-[#E9E8F1] p-3.5 dark:border-[#2C1F54]">
            <SearchInput value={search} onChange={setSearch} placeholder="Search conversations…" />
            <div className="flex items-center justify-between text-xs text-[#8A7EB0] dark:text-[#A99EC9]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={unreadOnly}
                  onChange={(e) => setUnreadOnly(e.target.checked)}
                  className="rounded border-[#D4CCFB] text-[#6246EA] focus:ring-[#6246EA]/30"
                />
                <span>Unread only</span>
              </label>
              <span className="font-mono text-[11px] tabular-nums">
                {conversations.data?.length || 0} threads
              </span>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {conversations.isLoading ? (
              <LoadingSkeleton rows={5} className="p-2" />
            ) : conversations.data?.length ? (
              conversations.data.map((conversation: any) => {
                const isSelected = selected === conversation.id;
                return (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => {
                      setSelected(conversation.id);
                      if (conversation.unread_count > 0) markRead.mutate(conversation.id);
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl p-3 text-left transition",
                      isSelected
                        ? "bg-[#F3F1FE] ring-1 ring-[#D4CCFB] dark:bg-[#6246EA]/20 dark:ring-[#6246EA]/35"
                        : "hover:bg-[#F7F7FB] dark:hover:bg-[#191136]/60",
                    )}
                  >
                    <Avatar
                      name={conversation.customer_display_name}
                      src={conversation.customer_avatar_url}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-[#17152C] dark:text-[#F6F3FF]">
                          {conversation.customer_display_name}
                        </p>
                        {conversation.last_message_at && (
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#8A7EB0] dark:text-[#A99EC9]">
                            {new Date(conversation.last_message_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#8A7EB0] dark:text-[#A99EC9]">
                        {conversation.last_message_preview || "No messages yet"}
                      </p>
                    </div>
                    {conversation.unread_count > 0 && (
                      <motion.span
                        initial={{ scale: 0.7 }}
                        animate={{ scale: 1 }}
                        className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[#6246EA] px-1 font-mono text-[10px] font-semibold tabular-nums text-white"
                      >
                        {conversation.unread_count}
                      </motion.span>
                    )}
                  </button>
                );
              })
            ) : (
              <div className="p-4">
                <EmptyState
                  icon={Inbox}
                  title="No conversations yet"
                  description="Incoming Instagram DMs appear here automatically via Meta webhook or DM sync."
                />
              </div>
            )}
          </div>
        </aside>

        {/* CENTER: Chat Thread */}
        <section
          className={cn(
            "min-h-0 min-w-0 flex-col lg:flex",
            selected ? "flex" : "hidden",
          )}
        >
          <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E9E8F1] px-4 dark:border-[#2C1F54]">
            <div className="flex min-w-0 items-center gap-2.5">
              <IconButton
                label="Back to conversations"
                size="sm"
                className="lg:hidden"
                onClick={() => setSelected(null)}
              >
                <ChevronLeft size={18} />
              </IconButton>
              {selectedConversation && (
                <Avatar
                  name={conversationName}
                  src={selectedConversation.customer_avatar_url}
                  size="sm"
                />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                  {selected ? conversationName : "Select a conversation"}
                </p>
                {selectedConversation && (
                  <p className="truncate text-[11px] text-[#8A7EB0] dark:text-[#A99EC9]">
                    {selectedConversation.ai_takeover_paused
                      ? "Human takeover active"
                      : "AI automation eligible"}
                  </p>
                )}
              </div>
            </div>
            {selectedConversation?.status && (
              <Badge tone={selectedConversation.status === "resolved" ? "success" : "violet"}>
                {selectedConversation.status}
              </Badge>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#F7F7FB]/50 p-4 dark:bg-[#06040D]/40 sm:p-5">
            <AnimatePresence initial={false}>
              {messages.data?.map((message: any) => {
                const isDraft = message.ai_suggestion_status === "pending";
                const isOut = message.direction === "outgoing";
                return (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className={cn(
                      "max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 sm:max-w-[74%]",
                      isDraft
                        ? "ml-auto border border-[#D4CCFB] bg-[#F3F1FE] text-[#17152C] dark:border-[#6246EA]/40 dark:bg-[#6246EA]/15 dark:text-[#F6F3FF]"
                        : isOut
                          ? "ml-auto rounded-tr-sm bg-[#6246EA] text-white shadow-sm shadow-[#6246EA]/20"
                          : "rounded-tl-sm border border-[#E9E8F1] bg-white text-[#17152C] dark:border-[#2C1F54] dark:bg-[#110B24] dark:text-[#F6F3FF]",
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between gap-4 text-[10px] font-medium opacity-75">
                      <span className="inline-flex items-center gap-1 capitalize">
                        {message.sender_type === "ai" && <Bot size={11} />}
                        {message.sender_type}
                        {isDraft ? " · Draft" : ""}
                      </span>
                      <span className="font-mono tabular-nums">
                        {message.sent_at
                          ? new Date(message.sent_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </span>
                    </div>
                    <p className="break-words">{message.body}</p>
                    {isDraft && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          loading={approveSuggestion.isPending}
                          onClick={() => approveSuggestion.mutate(message)}
                        >
                          <CheckCircle2 size={13} />
                          Approve &amp; Send
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setBody(message.body)}
                        >
                          Edit draft
                        </Button>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {suggest.isPending && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="ml-auto flex w-fit items-center gap-2 rounded-2xl border border-[#D4CCFB] bg-[#F3F1FE] px-4 py-2.5 text-xs font-medium text-[#4F35CC] dark:border-[#6246EA]/40 dark:bg-[#6246EA]/15 dark:text-[#C4B8FD]"
              >
                <Sparkles size={14} className="animate-pulse" />
                <span>Gemini is drafting a reply…</span>
              </motion.div>
            )}

            {selected && !messages.isLoading && !messages.data?.length && (
              <p className="py-10 text-center text-xs text-[#8A7EB0] dark:text-[#A99EC9]">
                No messages in this conversation yet.
              </p>
            )}

            {!selected && (
              <div className="grid h-full place-items-center p-6">
                <EmptyState
                  icon={Inbox}
                  title="Choose a conversation"
                  description="Select a thread on the left to review history, draft Gemini AI replies, or take over manually."
                />
              </div>
            )}
          </div>

          {selected && (
            <form
              className="flex shrink-0 flex-wrap items-center gap-2 border-t border-[#E9E8F1] bg-white p-3.5 dark:border-[#2C1F54] dark:bg-[#110B24]"
              onSubmit={(event) => {
                event.preventDefault();
                if (body.trim()) send.mutate(body);
              }}
            >
              <Button
                variant="subtle"
                size="sm"
                loading={suggest.isPending}
                onClick={() => suggest.mutate()}
              >
                {!suggest.isPending && <Sparkles size={14} />}
                {suggest.isPending ? "Drafting…" : "Generate reply"}
              </Button>
              <input
                className={cn(controlBaseClass, "min-w-0 flex-1 py-2")}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Write a reply…"
              />
              <Button type="submit" size="sm" loading={send.isPending} disabled={!body.trim()}>
                {!send.isPending && <Send size={14} />}
                <span className="hidden sm:inline">Send</span>
              </Button>
            </form>
          )}
        </section>

        {/* RIGHT: Customer Info Panel */}
        {selectedConversation && showInfoPanel && (
          <aside className="hidden min-h-0 flex-col overflow-y-auto border-l border-[#E9E8F1] bg-white p-5 xl:flex dark:border-[#2C1F54] dark:bg-[#110B24]">
            <div className="flex flex-col items-center text-center">
              <Avatar
                name={conversationName}
                src={selectedConversation.customer_avatar_url}
                size="lg"
              />
              <p className="mt-3 text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                {conversationName}
              </p>
              {selectedConversation.customer_username && (
                <p className="text-xs text-[#8A7EB0] dark:text-[#A99EC9]">
                  @{selectedConversation.customer_username}
                </p>
              )}
            </div>

            <div className="mt-6 space-y-4 border-t border-[#E9E8F1] pt-5 text-xs dark:border-[#2C1F54]">
              <div>
                <p className="font-medium text-[#8A7EB0] dark:text-[#A99EC9]">Status</p>
                <div className="mt-1.5">
                  <StatusIndicator
                    label={selectedConversation.status === "resolved" ? "Resolved" : "Open conversation"}
                    tone={selectedConversation.status === "resolved" ? "success" : "violet"}
                  />
                </div>
              </div>
              <div>
                <p className="font-medium text-[#8A7EB0] dark:text-[#A99EC9]">Automation control</p>
                <div className="mt-1.5">
                  <StatusIndicator
                    label={selectedConversation.ai_takeover_paused ? "Paused (human takeover)" : "AI ready"}
                    tone={selectedConversation.ai_takeover_paused ? "warning" : "success"}
                  />
                </div>
              </div>
              <div>
                <p className="font-medium text-[#8A7EB0] dark:text-[#A99EC9]">Messages loaded</p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-[#17152C] dark:text-[#F6F3FF]">
                  {messages.data?.length ?? 0}
                </p>
              </div>
              {selectedConversation.last_message_at && (
                <div>
                  <p className="font-medium text-[#8A7EB0] dark:text-[#A99EC9]">Last activity</p>
                  <p className="mt-1 text-[#17152C] dark:text-[#F6F3FF]">
                    {new Date(selectedConversation.last_message_at).toLocaleString()}
                  </p>
                </div>
              )}
              <div className="rounded-lg border border-[#E9E8F1] bg-[#F7F7FB] p-3 text-[11px] leading-5 text-[#8A7EB0] dark:border-[#2C1F54] dark:bg-[#06040D] dark:text-[#A99EC9]">
                Tags, lead scores, and internal notes are not stored in the current Django schema, so
                only verified conversation details are shown.
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
