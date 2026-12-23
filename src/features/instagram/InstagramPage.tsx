import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Camera,
  Plus,
  ShieldCheck,
  Unlink,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  MessageSquareText,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import api from "../../services/api";
import PageShell, { Card, buttonClass } from "../../components/PageShell";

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
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<string | null>(null);
  const [diagnosticsByAccount, setDiagnosticsByAccount] = useState<Record<string, any>>({});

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
      setErrorMsg(
        ex.response?.data?.detail ||
          "Meta Unified Login is not configured on the server.",
      );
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
      setErrorMsg("");
      setSuccessMsg(
        names
          ? `Connected ${names} via Meta Unified Login.`
          : "Selected Instagram account(s) connected.",
      );
      setSelectedIgIds([]);
      setParams({}, { replace: true });
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
    onError: (ex: any) => {
      setErrorMsg(
        ex.response?.data?.detail || "Unable to connect selected Instagram accounts.",
      );
    },
  });

  const sync = useMutation({
    mutationFn: (id: string) => api.post(`/instagram/accounts/${id}/sync/`, {}),
    onSuccess: () => {
      setSuccessMsg("Account profile and webhook status synced with Meta Graph API.");
      setErrorMsg("");
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
    onError: (ex: any) => {
      setErrorMsg(ex.response?.data?.detail || "Unable to sync account.");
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
        setErrorMsg(`Diagnostics found ${data.issues.length} issue(s): ${data.issues.join(" ")}`);
      } else {
        setErrorMsg("");
        setSuccessMsg("Meta DM diagnostics passed: token, permissions, and assigned Instagram account ID verified.");
      }
    },
    onError: (ex: any) => {
      const data = ex?.response?.data;
      setErrorMsg(
        data?.detail
          ? `${data.detail}${data.hint ? ` ${data.hint}` : ""}`
          : "Unable to run Meta DM diagnostics.",
      );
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
      setSuccessMsg(
        `Synced ${data?.conversations_synced ?? 0} conversation(s) and ${data?.messages_created ?? 0} new message(s)${skippedNote}.`,
      );
      qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (ex: any) => {
      const data = ex?.response?.data;
      const detail = data?.detail || "Unable to sync Instagram DMs.";
      const hint = data?.hint ? ` ${data.hint}` : "";
      setErrorMsg(`${detail}${hint}`);
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/instagram/accounts/${id}/`),
    onSuccess: () => {
      setConfirmDisconnectId(null);
      setErrorMsg("");
      setSuccessMsg("Instagram account disconnected.");
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
    onError: (ex: any) => {
      setErrorMsg(ex.response?.data?.detail || "Unable to disconnect account.");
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

  return (
    <PageShell
      title="Instagram accounts"
      description="Connect Instagram Business or Creator accounts via Meta Unified Login (Facebook Login for Business)."
      action={
        <button
          className={buttonClass}
          onClick={() => connect.mutate()}
          disabled={connect.isPending}
        >
          <Plus size={17} />
          {connect.isPending ? "Redirecting…" : "Connect Instagram"}
        </button>
      }
    >
      {combinedError && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Instagram connection issue</p>
            <p className="mt-1">{combinedError}</p>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {selectionId && pendingSelection.data?.accounts && (
        <Card title="Select Instagram account(s) to connect">
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
            Multiple assigned Instagram Professional accounts were returned by Meta Unified Login
            {pendingSelection.data.client_business_id
              ? ` (Business ID: ${pendingSelection.data.client_business_id})`
              : ""}
            . Choose which accounts to connect to your workspace:
          </p>
          <div className="space-y-2.5">
            {pendingSelection.data.accounts.map((candidate: any) => {
              const checked = selectedIgIds.includes(candidate.ig_user_id);
              return (
                <label
                  key={candidate.ig_user_id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                    checked
                      ? "border-brand-400 bg-brand-50/70 dark:bg-brand-950/30"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-700"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelection(candidate.ig_user_id)}
                    className="h-4 w-4 rounded border-slate-300 text-brand-600"
                  />
                  {candidate.profile_picture_url ? (
                    <img
                      src={candidate.profile_picture_url}
                      alt={candidate.username || candidate.ig_user_id}
                      className="h-10 w-10 rounded-xl object-cover"
                    />
                  ) : (
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-fuchsia-500 via-pink-500 to-amber-400 text-white">
                      <Camera size={18} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">
                      @{candidate.username || candidate.ig_user_id}
                      {candidate.name ? ` · ${candidate.name}` : ""}
                    </p>
                    <p className="text-xs text-slate-500">
                      ID: {candidate.ig_user_id}
                      {candidate.followers_count > 0
                        ? ` · ${candidate.followers_count.toLocaleString()} followers`
                        : ""}
                      {candidate.already_connected ? " · Already connected (will refresh token)" : ""}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              className={buttonClass}
              disabled={!selectedIgIds.length || confirmSelection.isPending}
              onClick={() => confirmSelection.mutate()}
            >
              <CheckCircle2 size={16} />
              {confirmSelection.isPending
                ? "Connecting…"
                : `Connect ${selectedIgIds.length || ""} selected`}
            </button>
            <button
              type="button"
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              onClick={() => {
                setSelectedIgIds([]);
                setParams({}, { replace: true });
              }}
            >
              Cancel
            </button>
          </div>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <Card title="Connected accounts">
          {accounts.isLoading && (
            <p className="py-8 text-center text-sm text-slate-500">Loading accounts…</p>
          )}
          <div className="space-y-3">
            {accounts.data?.map((a: any) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-700"
              >
                {a.profile_picture_url ? (
                  <img
                    src={a.profile_picture_url}
                    alt={a.username}
                    className="h-12 w-12 rounded-2xl object-cover"
                  />
                ) : (
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-500 via-pink-500 to-amber-400 text-white">
                    <Camera size={22} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">
                    @{a.username || a.ig_business_account_id}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span
                      className={`h-2 w-2 rounded-full ${a.is_active && !a.token_expired ? "bg-emerald-500" : "bg-amber-400"}`}
                    />
                    {a.status === "expired" || a.token_expired
                      ? "Credentials expired — reconnect required"
                      : a.is_active
                        ? "Connected (Meta Unified Login)"
                        : "Disconnected"}
                    {a.client_business_id && `· Business ${a.client_business_id}`}
                    {a.webhook_subscribed && "· Webhooks active"}
                    {a.followers_count > 0 && `· ${a.followers_count.toLocaleString()} followers`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700"
                    onClick={() => sync.mutate(a.id)}
                    disabled={sync.isPending}
                  >
                    <RefreshCw size={14} className={sync.isPending ? "animate-spin" : ""} />
                    Sync
                  </button>
                  <button
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700"
                    onClick={() => syncMessages.mutate(a.id)}
                    disabled={syncMessages.isPending}
                  >
                    <MessageSquareText size={14} />
                    {syncMessages.isPending ? "Fetching…" : "Sync DMs"}
                  </button>
                  <button
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700"
                    onClick={() => runDiagnostics.mutate(a.id)}
                    disabled={runDiagnostics.isPending}
                  >
                    <Activity size={14} />
                    {runDiagnostics.isPending ? "Checking…" : "Diagnostics"}
                  </button>
                  {confirmDisconnectId === a.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                        onClick={() => remove.mutate(a.id)}
                        disabled={remove.isPending}
                      >
                        Confirm
                      </button>
                      <button
                        className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700"
                        onClick={() => setConfirmDisconnectId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      onClick={() => setConfirmDisconnectId(a.id)}
                    >
                      <Unlink size={14} />
                      Disconnect
                    </button>
                  )}
                </div>
                {diagnosticsByAccount[a.id] && (
                  <div className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                    <div className="flex flex-wrap gap-x-4 gap-y-1 font-medium">
                      <span>
                        Host: <code className="font-mono">{diagnosticsByAccount[a.id].graph_api_host}/{diagnosticsByAccount[a.id].graph_api_version}</code>
                      </span>
                      <span>
                        Token: {diagnosticsByAccount[a.id].token_valid === true ? "Valid" : diagnosticsByAccount[a.id].token_valid === false ? "Invalid/Expired" : "Unknown"}
                      </span>
                      <span>
                        instagram_manage_messages:{" "}
                        {diagnosticsByAccount[a.id].permissions?.has_instagram_manage_messages
                          ? "Granted"
                          : diagnosticsByAccount[a.id].permissions?.error
                            ? "Error"
                            : "Missing"}
                      </span>
                      <span>
                        Account ID match:{" "}
                        {diagnosticsByAccount[a.id].assigned_account_check?.matches_assigned_account
                          ? "Verified"
                          : diagnosticsByAccount[a.id].assigned_account_check?.error
                            ? "Error"
                            : "Mismatch"}
                      </span>
                      <span>
                        Webhooks:{" "}
                        {diagnosticsByAccount[a.id].webhook_subscription?.subscribed
                          ? `Subscribed (${(diagnosticsByAccount[a.id].webhook_subscription?.subscribed_fields || []).join(", ") || "active"})`
                          : diagnosticsByAccount[a.id].webhook_subscription?.error
                            ? "Check failed"
                            : "Not subscribed"}
                      </span>
                    </div>
                    {diagnosticsByAccount[a.id].issues?.length > 0 && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-4 text-amber-800 dark:text-amber-300">
                        {diagnosticsByAccount[a.id].issues.map((issue: string, idx: number) => (
                          <li key={idx}>{issue}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          {!accounts.isLoading && !accounts.data?.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center dark:border-slate-700">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-100 to-amber-100 text-fuchsia-600">
                <Camera size={26} />
              </span>
              <h3 className="mt-4 font-bold">No Instagram account connected</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">
                Connections are never simulated. Click Connect Instagram to authorize your Instagram Professional accounts via Meta Unified Login.
              </p>
            </div>
          )}
        </Card>

        <Card title="Connection requirements">
          <div className="space-y-4 text-sm">
            <div className="flex gap-3">
              <ShieldCheck className="shrink-0 text-brand-600" size={19} />
              <div>
                <p className="font-semibold">Meta Unified Login</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Uses Facebook Login for Business to assign Instagram Business/Creator accounts to your workspace.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <ShieldCheck className="shrink-0 text-brand-600" size={19} />
              <div>
                <p className="font-semibold">Encrypted token storage</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  System User access tokens are encrypted with Fernet at rest in PostgreSQL and never returned to the browser.
                </p>
              </div>
            </div>
            {status.data?.missing_env?.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-bold">Pending backend secrets:</p>
                <ul className="mt-1.5 list-disc pl-4 font-mono">
                  {status.data.missing_env.map((v: string) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <p className="font-semibold">Webhook endpoint:</p>
              <p className="mt-1 break-all font-mono">{webhookPath}</p>
            </div>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
