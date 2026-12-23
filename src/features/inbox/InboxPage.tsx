import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronLeft,
  Inbox,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  UserRoundCheck,
} from "lucide-react";
import api from "../../services/api";
import PageShell, { buttonClass, inputClass } from "../../components/PageShell";

export default function InboxPage() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [search, setSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [banner, setBanner] = useState<{ type: "error" | "success"; text: string } | null>(null);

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

  const send = useMutation({
    mutationFn: (text: string) =>
      api.post(`/conversations/${selected}/messages/`, { body: text }),
    onSuccess: (res) => {
      setBody("");
      const status = res.data?.delivery_status;
      setBanner({
        type: "success",
        text:
          status === "delivered"
            ? "Reply delivered via Meta Instagram Send API."
            : "Reply saved in PostgreSQL. Connect an Instagram account for live DM delivery.",
      });
      qc.invalidateQueries({ queryKey: ["messages", selected] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (ex: any) => {
      setBanner({
        type: "error",
        text: ex.response?.data?.detail || "Failed to send message.",
      });
    },
  });

  const suggest = useMutation({
    mutationFn: () => api.post(`/conversations/${selected}/suggest/`, {}),
    onSuccess: (res) => {
      setBody(res.data?.suggestion || "");
      setBanner({ type: "success", text: "Gemini drafted a reply suggestion for review." });
      qc.invalidateQueries({ queryKey: ["messages", selected] });
    },
    onError: (ex: any) => {
      setBanner({
        type: "error",
        text: ex.response?.data?.detail || "Unable to generate Gemini suggestion.",
      });
    },
  });

  const approveSuggestion = useMutation({
    mutationFn: async (msg: any) => {
      await api.post(`/conversations/${selected}/suggestions/${msg.id}/approve/`, {});
      await api.post(`/conversations/${selected}/messages/`, { body: msg.body });
    },
    onSuccess: () => {
      setBanner({ type: "success", text: "Suggestion approved and sent." });
      qc.invalidateQueries({ queryKey: ["messages", selected] });
    },
    onError: (ex: any) => {
      setBanner({
        type: "error",
        text: ex.response?.data?.detail || "Failed to approve suggestion.",
      });
    },
  });

  const takeover = useMutation({
    mutationFn: (resume: boolean) =>
      api.post(`/conversations/${selected}/takeover/`, { resume }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["conversations"] }),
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

  const igAccounts = useQuery({
    queryKey: ["instagram-accounts"],
    queryFn: async () => (await api.get("/instagram/accounts/")).data || [],
  });

  const syncDms = useMutation({
    mutationFn: async () => {
      const connected = (igAccounts.data || []).filter((a: any) => a.status === "connected");
      if (!connected.length) {
        return {
          conversations_synced: 0,
          messages_created: 0,
          threads_skipped: 0,
          no_account: true,
          errors: [] as string[],
        };
      }
      let totalConvs = 0;
      let totalMsgs = 0;
      let totalSkipped = 0;
      const errors: string[] = [];
      for (const acc of connected) {
        try {
          const res = (await api.post(`/instagram/accounts/${acc.id}/sync-messages/`, {})).data;
          totalConvs += res?.conversations_synced || 0;
          totalMsgs += res?.messages_created || 0;
          totalSkipped += res?.threads_skipped || 0;
        } catch (err: any) {
          const data = err?.response?.data || {};
          const detail = data.detail || "Unable to sync DMs from Meta Graph API.";
          const hint = data.hint ? ` ${data.hint}` : "";
          const label = acc.username ? `@${acc.username}` : acc.ig_user_id || "Account";
          errors.push(`${label}: ${detail}${hint}`);
        }
      }
      if (errors.length === connected.length) {
        throw new Error(errors.join(" | "));
      }
      return {
        conversations_synced: totalConvs,
        messages_created: totalMsgs,
        threads_skipped: totalSkipped,
        no_account: false,
        errors,
      };
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["conversations"] });
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
      if (selected) qc.invalidateQueries({ queryKey: ["messages", selected] });
      if (res.no_account) {
        setBanner({
          type: "success",
          text: "Inbox refreshed. Connect an Instagram account to sync live DMs from Meta.",
        });
        return;
      }
      const skippedNote = res.threads_skipped
        ? ` (${res.threads_skipped} thread(s) skipped)`
        : "";
      if (res.errors.length) {
        setBanner({
          type: "error",
          text: `Synced ${res.conversations_synced} conversation(s) and ${res.messages_created} message(s)${skippedNote}. Issues: ${res.errors.join(" | ")}`,
        });
        return;
      }
      setBanner({
        type: "success",
        text: `Synced ${res.conversations_synced} conversation(s) and ${res.messages_created} message(s) from Meta${skippedNote}.`,
      });
    },
    onError: (ex: any) => {
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
      const data = ex?.response?.data;
      const detail = data?.detail || ex?.message || "Unable to sync DMs from Meta Graph API.";
      const hint = data?.hint ? ` ${data.hint}` : "";
      setBanner({
        type: "error",
        text: `${detail}${hint}`,
      });
    },
  });

  const selectedConversation = conversations.data?.find((c: any) => c.id === selected);
  const conversationName =
    selectedConversation?.customer_display_name ||
    selectedConversation?.customer_external_id ||
    "Conversation";

  return (
    <PageShell
      title="Inbox"
      description="Manage real Instagram DM conversations, Gemini suggestions, and human handovers."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
            onClick={() => syncDms.mutate()}
            disabled={syncDms.isPending}
          >
            <RefreshCw size={15} className={syncDms.isPending || conversations.isFetching ? "animate-spin" : ""} />
            {syncDms.isPending ? "Syncing DMs…" : "Sync DMs"}
          </button>
          {selectedConversation && (
            <>
              <button
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                onClick={() =>
                  updateStatus.mutate(
                    selectedConversation.status === "resolved" ? "open" : "resolved",
                  )
                }
              >
                <CheckCircle2 size={15} />
                {selectedConversation.status === "resolved" ? "Reopen" : "Resolve"}
              </button>
              <button
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                onClick={() => takeover.mutate(Boolean(selectedConversation.ai_takeover_paused))}
              >
                <UserRoundCheck size={15} />
                {selectedConversation.ai_takeover_paused ? "Resume AI" : "Pause AI"}
              </button>
            </>
          )}
        </div>
      }
    >
      {banner && (
        <div
          className={`rounded-xl border p-3 text-sm ${
            banner.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="grid min-h-[65vh] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_32px_rgba(15,23,42,.04)] dark:border-slate-800 dark:bg-slate-900 lg:min-h-[620px] lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside
          className={`${selected ? "hidden" : "flex"} min-h-0 flex-col border-b border-slate-200 lg:flex lg:border-b-0 lg:border-r dark:border-slate-800`}
        >
          <div className="space-y-2 border-b border-slate-100 p-3 dark:border-slate-800">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-3 text-slate-400" />
              <input
                className={`${inputClass} pl-9`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations…"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
              />
              Unread only ({conversations.data?.length || 0})
            </label>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2 lg:max-h-[520px]">
            {conversations.data?.map((conversation: any) => (
              <button
                key={conversation.id}
                onClick={() => {
                  setSelected(conversation.id);
                  if (conversation.unread_count > 0) markRead.mutate(conversation.id);
                }}
                className={`mb-1 w-full rounded-xl p-3 text-left transition ${
                  selected === conversation.id
                    ? "bg-brand-50 ring-1 ring-brand-100 dark:bg-brand-950/30"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <div className="flex items-center gap-3">
                  {conversation.customer_avatar_url ? (
                    <img
                      src={conversation.customer_avatar_url}
                      alt={conversation.customer_display_name}
                      className="h-9 w-9 rounded-full object-cover"
                    />
                  ) : (
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-100 to-violet-200 text-xs font-bold text-brand-700">
                      {(conversation.customer_display_name || "U").charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">
                      {conversation.customer_display_name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {conversation.last_message_preview || "No messages yet"}
                    </p>
                  </div>
                  {conversation.unread_count > 0 && (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-600 text-[10px] text-white">
                      {conversation.unread_count}
                    </span>
                  )}
                </div>
              </button>
            ))}
            {!conversations.isLoading && !conversations.data?.length && (
              <div className="py-14 text-center px-4">
                <Inbox className="mx-auto text-slate-300" size={36} />
                <p className="mt-3 text-sm font-semibold text-slate-600">No conversations yet</p>
                <p className="mt-1 text-xs text-slate-400">
                  Real Instagram DMs will appear here automatically once your Meta webhook receives events.
                </p>
              </div>
            )}
          </div>
        </aside>

        <section
          className={`${selected ? "flex" : "hidden"} min-h-[65vh] min-w-0 flex-col lg:flex`}
        >
          <div className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-100 px-3 dark:border-slate-800 sm:px-5">
            <button
              type="button"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 lg:hidden"
              onClick={() => setSelected(null)}
              aria-label="Back to conversations"
            >
              <ChevronLeft size={20} />
            </button>
            <p className="truncate text-sm font-bold">
              {selected ? conversationName : "Select a conversation"}
            </p>
            {selectedConversation?.status && (
              <span className="ml-auto rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-slate-600">
                {selectedConversation.status}
              </span>
            )}
          </div>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
            {messages.data?.map((message: any) => (
              <div
                key={message.id}
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 sm:max-w-[76%] ${
                  message.ai_suggestion_status === "pending"
                    ? "ml-auto border border-brand-200 bg-brand-50 text-brand-950"
                    : message.direction === "outgoing"
                      ? "ml-auto rounded-tr-md bg-brand-600 text-white"
                      : "rounded-tl-md bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-4 text-[10px] font-semibold opacity-75">
                  <span className="uppercase">{message.sender_type}</span>
                  <span>{message.sent_at ? new Date(message.sent_at).toLocaleTimeString() : ""}</span>
                </div>
                <p className="break-words">{message.body}</p>
                {message.ai_suggestion_status === "pending" && (
                  <button
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-700"
                    onClick={() => approveSuggestion.mutate(message)}
                  >
                    <CheckCircle2 size={13} />
                    Approve & Send
                  </button>
                )}
              </div>
            ))}
            {selected && !messages.data?.length && (
              <p className="text-center text-sm text-slate-400">
                No messages in this conversation.
              </p>
            )}
            {!selected && (
              <div className="grid h-full place-items-center">
                <div className="text-center">
                  <Inbox className="mx-auto text-slate-300" size={42} />
                  <p className="mt-3 text-sm text-slate-500">
                    Choose a conversation to view history and reply with Gemini AI
                  </p>
                </div>
              </div>
            )}
          </div>
          {selected && (
            <form
              className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-100 p-3 dark:border-slate-800 sm:p-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (body.trim()) send.mutate(body);
              }}
            >
              <button
                type="button"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 text-xs font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-50"
                onClick={() => suggest.mutate()}
                disabled={suggest.isPending}
              >
                <Sparkles size={15} />
                {suggest.isPending ? "Drafting…" : "Gemini Suggest"}
              </button>
              <input
                className={`${inputClass} min-w-0 flex-1`}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Write a reply…"
              />
              <button
                className={buttonClass}
                disabled={!body.trim() || send.isPending}
              >
                <Send size={16} />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          )}
        </section>
      </div>
    </PageShell>
  );
}
