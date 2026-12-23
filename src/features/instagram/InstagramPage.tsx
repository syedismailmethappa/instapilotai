import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  MessageSquareText,
  Plus,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import api from "../../services/api";
import {
  Avatar,
  Badge,
  Button,
  ChartCard,
  ConfirmationDialog,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  StatusIndicator,
} from "../../components/ui";
import { useToast } from "../../components/ui/ToastContext";

const ERROR_MESSAGES: Record<string, string> = {
  oauth_denied: "Meta authorization was cancelled or denied.",
  invalid_state: "Your OAuth security state was invalid, expired, or already used. Please try again.",
  missing_config: "Meta Unified Login environment variables are not configured on the server.",
  missing_code: "Meta did not return an authorization code.",
  no_assigned_accounts:
    "No Instagram Professional accounts were shared during Unified Login. Ensure your Instagram Business/Creator account is assigned in Meta Business Portfolio.",
  account_already_connected:
    "This Instagram account is already connected to another workspace. Disconnect it there first.",
  encryption_error:
    "Server token encryption failed. Verify FIELD_ENCRYPTION_KEY is configured in the backend environment.",
  database_error:
    "Database error saving the Instagram connection. Verify PostgreSQL migrations have been applied.",
  token_exchange_failed: "Unable to complete Meta token exchange or retrieve assigned Instagram accounts.",
};

export default function InstagramPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [errorMsg, setErrorMsg] = useState("");
  const connectedParam = params.get("connected");
  const connectedUsername = params.get("username");
  const selectionId = params.get("selection_id");
  const oauthError = params.get("error");
  const oauthErrorDescription = params.get("error_description");

  const [successMsg, setSuccessMsg] = useState(() => {
    if (connectedParam === "1") {
      return connectedUsername
        ? `Connected @${connectedUsername} via Meta Unified Login.`
        : "Instagram professional account connected successfully.";
    }
    return "";
  });
  const [selectedIgIds, setSelectedIgIds] = useState<string[]>([]);
  const [disconnectTarget, setDisconnectTarget] = useState<{ id: string; label: string } | null>(null);
  const [diagnosticsByAccount, setDiagnosticsByAccount] = useState<Record<string, any>>({});
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const status = useQuery({
    queryKey: ["instagram-status"],
    queryFn: async () => (await api.get("/instagram/status/")).data,
  });

  const accounts = useQuery({
    queryKey: ["instagram-accounts"],
    queryFn: async () => (await api.get("/instagram/accounts/")).data,
  });

  const pendingSelection = useQuery({
    queryKey: ["instagram-selection", selectionId],
    queryFn: async () => (await api.get(`/instagram/selections/${selectionId}/`)).data,
    enabled: Boolean(selectionId),
    retry: false,
  });

  useEffect(() => {
    if (pendingSelection.data?.accounts?.length && selectedIgIds.length === 0) {
      setSelectedIgIds([pendingSelection.data.accounts[0].ig_user_id]);
    }
  }, [pendingSelection.data, selectedIgIds.length]);

  const connect = useMutation({
    mutationFn: async () => (await api.get("/instagram/connect/")).data,
    onSuccess: (data) => {
      setErrorMsg("");
      if (data?.authorization_url) {
        window.location.href = data.authorization_url;
      }
    },
    onError: (ex: any) => {
      const msg =
        ex.response?.data?.detail || "Meta Unified Login is not configured on the server.";
      setErrorMsg(msg);
      toast({ title: "Unable to start OAuth", description: msg, variant: "error" });
    },
  });

  const confirmSelection = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/instagram/selections/${selectionId}/connect/`, {
          ig_user_ids: selectedIgIds,
        })
      ).data,
    onSuccess: (data) => {
      const names = (data?.connected_accounts || [])
        .map((a: any) => (a.username ? `@${a.username}` : a.ig_user_id))
        .join(", ");
      const msg = names
        ? `Connected ${names} via Meta Unified Login.`
        : "Selected Instagram account(s) connected.";
      setErrorMsg("");
      setSuccessMsg(msg);
      toast({ title: "Accounts connected", description: msg, variant: "success" });
      setSelectedIgIds([]);
      setParams({}, { replace: true });
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
    onError: (ex: any) => {
      const msg = ex.response?.data?.detail || "Unable to connect selected Instagram accounts.";
      setErrorMsg(msg);
      toast({ title: "Connection failed", description: msg, variant: "error" });
    },
  });

  const sync = useMutation({
    mutationFn: (id: string) => api.post(`/instagram/accounts/${id}/sync/`, {}),
    onSuccess: () => {
      const msg = "Account profile and webhook status synced with Meta Graph API.";
      setSuccessMsg(msg);
      setErrorMsg("");
      toast({ title: "Account synced", description: msg, variant: "success" });
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
    onError: (ex: any) => {
      const msg = ex.response?.data?.detail || "Unable to sync account.";
      setErrorMsg(msg);
      toast({ title: "Sync failed", description: msg, variant: "error" });
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
  });

  const runDiagnostics = useMutation({
    mutationFn: async (id: string) => ({
      id,
      data: (await api.get(`/instagram/accounts/${id}/diagnostics/`)).data,
    }),
    onSuccess: ({ id, data }) => {
      setDiagnosticsByAccount((prev) => ({ ...prev, [id]: data }));
      if (data?.issues?.length) {
        const msg = `Diagnostics found ${data.issues.length} issue(s): ${data.issues.join(" ")}`;
        setErrorMsg(msg);
        toast({ title: "Diagnostics flagged issues", description: `${data.issues.length} issue(s) found`, variant: "warning" });
      } else {
        setErrorMsg("");
        const msg = "Meta DM diagnostics passed: token, permissions, and assigned Instagram account ID verified.";
        setSuccessMsg(msg);
        toast({ title: "Diagnostics passed", variant: "success" });
      }
    },
    onError: (ex: any) => {
      const data = ex?.response?.data;
      const msg = data?.detail
        ? `${data.detail}${data.hint ? ` ${data.hint}` : ""}`
        : "Unable to run Meta DM diagnostics.";
      setErrorMsg(msg);
      toast({ title: "Diagnostics failed", description: msg, variant: "error" });
    },
  });

  const syncMessages = useMutation({
    mutationFn: async (id: string) =>
      (await api.post(`/instagram/accounts/${id}/sync-messages/`, {})).data,
    onSuccess: (data) => {
      setErrorMsg("");
      const skippedNote = data?.threads_skipped
        ? ` (${data.threads_skipped} thread(s) skipped)`
        : "";
      const msg = `Synced ${data?.conversations_synced ?? 0} conversation(s) and ${data?.messages_created ?? 0} new message(s)${skippedNote}.`;
      setSuccessMsg(msg);
      toast({ title: "DMs synchronized", description: msg, variant: "success" });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      qc.invalidateQueries({ queryKey: ["messages"] });
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
      qc.invalidateQueries({ queryKey: ["analytics-overview"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (ex: any) => {
      const data = ex?.response?.data;
      const detail = data?.detail || "Unable to sync Instagram DMs.";
      const hint = data?.hint ? ` ${data.hint}` : "";
      const msg = `${detail}${hint}`;
      setErrorMsg(msg);
      toast({ title: "DM sync failed", description: detail, variant: "error" });
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/instagram/accounts/${id}/`),
    onSuccess: () => {
      const label = disconnectTarget?.label;
      setDisconnectTarget(null);
      setErrorMsg("");
      setSuccessMsg("Instagram account disconnected.");
      toast({ title: "Account disconnected", description: label, variant: "success" });
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
    onError: (ex: any) => {
      const msg = ex.response?.data?.detail || "Unable to disconnect account.";
      setErrorMsg(msg);
      toast({ title: "Disconnect failed", description: msg, variant: "error" });
    },
  });

  const resolvedOauthError = oauthError
    ? oauthErrorDescription || ERROR_MESSAGES[oauthError] || oauthError
    : "";
  const selectionLoadError = pendingSelection.isError
    ? (pendingSelection.error as any)?.response?.data?.detail ||
      "Account selection session is invalid or expired. Please reconnect Instagram."
    : "";
  const combinedError = errorMsg || resolvedOauthError || selectionLoadError;

  const toggleSelection = (igUserId: string) => {
    setSelectedIgIds((prev) =>
      prev.includes(igUserId) ? prev.filter((id) => id !== igUserId) : [...prev, igUserId],
    );
  };

  const apiOrigin = (import.meta.env.VITE_API_ORIGIN || "").replace(/\/+$/, "");
  const webhookPath = `${apiOrigin}/api/v1/webhooks/instagram/`;

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookPath);
      setCopiedWebhook(true);
      toast({ title: "Webhook URL copied", variant: "success" });
      window.setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      toast({ title: "Could not copy URL", variant: "warning" });
    }
  };

  const accountList: any[] = Array.isArray(accounts.data) ? accounts.data : [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1320px] space-y-6"
    >
      <PageHeader
        title="Instagram Accounts"
        description="Connect Instagram Business or Creator accounts via Meta Unified Login (Facebook Login for Business)."
        action={
          <Button onClick={() => connect.mutate()} loading={connect.isPending}>
            <Plus size={16} />
            Connect Instagram
          </Button>
        }
      />

      {combinedError && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold">Instagram connection issue</p>
            <p className="mt-1 text-xs leading-5">{combinedError}</p>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          <CheckCircle2 size={17} className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {selectionId && pendingSelection.data?.accounts && (
        <ChartCard
          title="Select Instagram account(s) to connect"
          subtitle={`Multiple assigned Instagram Professional accounts were returned by Meta Unified Login${
            pendingSelection.data.client_business_id
              ? ` (Business ID: ${pendingSelection.data.client_business_id})`
              : ""
          }.`}
        >
          <div className="space-y-2.5">
            {pendingSelection.data.accounts.map((candidate: any) => {
              const checked = selectedIgIds.includes(candidate.ig_user_id);
              return (
                <label
                  key={candidate.ig_user_id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition ${
                    checked
                      ? "border-[#16A34A] bg-[#ECFDF3]/70 dark:border-[#4ADE80] dark:bg-[#16A34A]/15"
                      : "border-[#DCE9E0] hover:bg-[#F3F8F5] dark:border-[#1E3A2A] dark:hover:bg-[#112218]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelection(candidate.ig_user_id)}
                    className="h-4 w-4 rounded border-[#C5DACD] text-[#16A34A] focus:ring-[#16A34A]"
                  />
                  <Avatar
                    name={candidate.username || candidate.ig_user_id}
                    src={candidate.profile_picture_url}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#0F2417] dark:text-[#F2FAF4]">
                      @{candidate.username || candidate.ig_user_id}
                      {candidate.name ? ` · ${candidate.name}` : ""}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#69907A] dark:text-[#8CB39B]">
                      ID: {candidate.ig_user_id}
                      {candidate.followers_count > 0
                        ? ` · ${candidate.followers_count.toLocaleString()} followers`
                        : ""}
                      {candidate.already_connected ? " · Will refresh token" : ""}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              disabled={!selectedIgIds.length}
              loading={confirmSelection.isPending}
              onClick={() => confirmSelection.mutate()}
            >
              <CheckCircle2 size={15} />
              Connect {selectedIgIds.length || ""} selected
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setSelectedIgIds([]);
                setParams({}, { replace: true });
              }}
            >
              Cancel
            </Button>
          </div>
        </ChartCard>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <ChartCard
          title="Connected accounts"
          subtitle="Manage OAuth health, webhook subscriptions, DM synchronization, and diagnostics."
        >
          {accounts.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : accountList.length ? (
            <div className="space-y-3.5">
              {accountList.map((a: any) => {
                const expired = a.status === "expired" || a.token_expired;
                const diag = diagnosticsByAccount[a.id];
                const handle = `@${a.username || a.ig_business_account_id}`;
                return (
                  <div
                    key={a.id}
                    className="rounded-xl border border-[#DCE9E0] bg-[#F3F8F5]/50 p-4 dark:border-[#1E3A2A] dark:bg-[#040B07]/50"
                  >
                    <div className="flex flex-wrap items-center gap-4">
                      <Avatar name={handle} src={a.profile_picture_url} size="lg" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-[#0F2417] dark:text-[#F2FAF4]">
                            {handle}
                          </p>
                          <StatusIndicator
                            tone={expired ? "warning" : a.is_active ? "success" : "neutral"}
                            label={expired ? "Expired" : a.is_active ? "Connected" : "Disconnected"}
                          />
                          <Badge tone={a.webhook_subscribed ? "info" : "neutral"}>
                            {a.webhook_subscribed ? "Webhook active" : "Webhook inactive"}
                          </Badge>
                        </div>
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums text-[#69907A] dark:text-[#8CB39B]">
                          <span>IG ID: {a.ig_business_account_id}</span>
                          {a.client_business_id && <span>Business: {a.client_business_id}</span>}
                          {a.followers_count > 0 && (
                            <span>{a.followers_count.toLocaleString()} followers</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#DCE9E0] pt-3.5 dark:border-[#1E3A2A]">
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={sync.isPending}
                        onClick={() => sync.mutate(a.id)}
                      >
                        <RefreshCw size={13} />
                        Sync
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={syncMessages.isPending}
                        onClick={() => syncMessages.mutate(a.id)}
                      >
                        <MessageSquareText size={13} />
                        Sync DMs
                      </Button>
                      <Button
                        variant="subtle"
                        size="sm"
                        loading={runDiagnostics.isPending}
                        onClick={() => runDiagnostics.mutate(a.id)}
                      >
                        <Activity size={13} />
                        Diagnostics
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="ml-auto text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/15"
                        onClick={() => setDisconnectTarget({ id: a.id, label: handle })}
                      >
                        <Unlink size={13} />
                        Disconnect
                      </Button>
                    </div>

                    <AnimatePresence>
                      {diag && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="mt-3 overflow-hidden rounded-lg border border-[#DCE9E0] bg-white p-3.5 text-xs dark:border-[#1E3A2A] dark:bg-[#0B1710]"
                        >
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#69907A] dark:text-[#8CB39B]">
                                Graph Host
                              </p>
                              <p className="mt-0.5 truncate font-mono text-[11px] text-[#0F2417] dark:text-[#F2FAF4]">
                                {diag.graph_api_host}/{diag.graph_api_version}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#69907A] dark:text-[#8CB39B]">
                                Access Token
                              </p>
                              <p className="mt-0.5">
                                <Badge
                                  tone={
                                    diag.token_valid === true
                                      ? "success"
                                      : diag.token_valid === false
                                        ? "error"
                                        : "neutral"
                                  }
                                >
                                  {diag.token_valid === true
                                    ? "Valid"
                                    : diag.token_valid === false
                                      ? "Invalid / Expired"
                                      : "Unknown"}
                                </Badge>
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#69907A] dark:text-[#8CB39B]">
                                instagram_manage_messages
                              </p>
                              <p className="mt-0.5">
                                <Badge
                                  tone={diag.permissions?.has_instagram_manage_messages ? "success" : "warning"}
                                >
                                  {diag.permissions?.has_instagram_manage_messages
                                    ? "Granted"
                                    : diag.permissions?.error
                                      ? "Error"
                                      : "Missing"}
                                </Badge>
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#69907A] dark:text-[#8CB39B]">
                                Account ID Match
                              </p>
                              <p className="mt-0.5">
                                <Badge
                                  tone={
                                    diag.assigned_account_check?.matches_assigned_account
                                      ? "success"
                                      : "warning"
                                  }
                                >
                                  {diag.assigned_account_check?.matches_assigned_account
                                    ? "Verified"
                                    : diag.assigned_account_check?.error
                                      ? "Error"
                                      : "Mismatch"}
                                </Badge>
                              </p>
                            </div>
                            <div className="sm:col-span-2">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#69907A] dark:text-[#8CB39B]">
                                Webhook Subscription
                              </p>
                              <p className="mt-0.5 text-[#0F2417] dark:text-[#F2FAF4]">
                                {diag.webhook_subscription?.subscribed
                                  ? `Subscribed (${(diag.webhook_subscription?.subscribed_fields || []).join(", ") || "active"})`
                                  : diag.webhook_subscription?.error
                                    ? "Check failed"
                                    : "Not subscribed"}
                              </p>
                            </div>
                          </div>
                          {diag.issues?.length > 0 && (
                            <ul className="mt-3 list-disc space-y-1 border-t border-[#DCE9E0] pl-4 pt-2.5 text-amber-800 dark:border-[#1E3A2A] dark:text-amber-300">
                              {diag.issues.map((issue: string, idx: number) => (
                                <li key={idx}>{issue}</li>
                              ))}
                            </ul>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Camera}
              title="No Instagram account connected"
              description="Connections are never simulated. Click Connect Instagram to authorize your Instagram Professional accounts via Meta Unified Login."
              action={
                <Button onClick={() => connect.mutate()} loading={connect.isPending}>
                  <Plus size={15} />
                  Connect Instagram
                </Button>
              }
            />
          )}
        </ChartCard>

        <ChartCard title="Connection requirements">
          <div className="space-y-4 text-xs">
            <div className="flex gap-3">
              <ShieldCheck className="mt-0.5 shrink-0 text-[#16A34A] dark:text-[#4ADE80]" size={17} />
              <div>
                <p className="font-semibold text-[#0F2417] dark:text-[#F2FAF4]">Meta Unified Login</p>
                <p className="mt-1 leading-5 text-[#69907A] dark:text-[#8CB39B]">
                  Uses Facebook Login for Business to assign Instagram Business/Creator accounts to your workspace.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <ShieldCheck className="mt-0.5 shrink-0 text-[#16A34A] dark:text-[#4ADE80]" size={17} />
              <div>
                <p className="font-semibold text-[#0F2417] dark:text-[#F2FAF4]">Encrypted token storage</p>
                <p className="mt-1 leading-5 text-[#69907A] dark:text-[#8CB39B]">
                  System User access tokens are encrypted with Fernet at rest in PostgreSQL and never returned to the browser.
                </p>
              </div>
            </div>

            {status.data?.missing_env?.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="font-semibold">Pending backend secrets:</p>
                <ul className="mt-1.5 list-disc pl-4 font-mono text-[11px]">
                  {status.data.missing_env.map((v: string) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-lg border border-[#DCE9E0] bg-[#F3F8F5] p-3 dark:border-[#1E3A2A] dark:bg-[#040B07]">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-[#0F2417] dark:text-[#F2FAF4]">Webhook endpoint</p>
                <Button variant="ghost" size="sm" onClick={copyWebhook} className="min-h-7 px-2 py-1 text-[11px]">
                  {copiedWebhook ? <Check size={12} /> : <Copy size={12} />}
                  {copiedWebhook ? "Copied" : "Copy"}
                </Button>
              </div>
              <p className="mt-1.5 break-all font-mono text-[11px] text-[#69907A] dark:text-[#8CB39B]">
                {webhookPath}
              </p>
            </div>
          </div>
        </ChartCard>
      </div>

      <ConfirmationDialog
        open={Boolean(disconnectTarget)}
        onClose={() => setDisconnectTarget(null)}
        onConfirm={() => disconnectTarget && remove.mutate(disconnectTarget.id)}
        title="Disconnect Instagram account"
        description={`Are you sure you want to disconnect ${disconnectTarget?.label || "this account"}? Incoming webhooks and automated replies for it will stop until reconnected.`}
        confirmLabel="Disconnect"
        loading={remove.isPending}
      />
    </motion.div>
  );
}
