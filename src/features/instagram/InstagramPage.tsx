import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  Plus,
  ShieldCheck,
  Unlink,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import api from "../../services/api";
import PageShell, { Card, buttonClass } from "../../components/PageShell";

export default function InstagramPage() {
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState(
    params.get("connected") === "1" ? "Instagram professional account connected successfully." : "",
  );
  const oauthError = params.get("error");

  const status = useQuery({
    queryKey: ["instagram-status"],
    queryFn: async () => (await api.get("/instagram/status/")).data,
  });

  const accounts = useQuery({
    queryKey: ["instagram-accounts"],
    queryFn: async () => (await api.get("/instagram/accounts/")).data,
  });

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
          "Meta Instagram OAuth is not configured on the server.",
      );
    },
  });

  const sync = useMutation({
    mutationFn: (id: string) => api.post(`/instagram/accounts/${id}/sync/`, {}),
    onSuccess: () => {
      setSuccessMsg("Account profile synced with Meta Graph API.");
      setErrorMsg("");
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
    onError: (ex: any) => {
      setErrorMsg(ex.response?.data?.detail || "Unable to sync account.");
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/instagram/accounts/${id}/`),
    onSuccess: () => {
      setSuccessMsg("Instagram account disconnected.");
      qc.invalidateQueries({ queryKey: ["instagram-accounts"] });
    },
  });

  return (
    <PageShell
      title="Instagram accounts"
      description="Connect professional Business or Creator accounts via official Meta Instagram OAuth."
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
      {(errorMsg || oauthError) && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Meta OAuth configuration required</p>
            <p className="mt-1">{errorMsg || oauthError}</p>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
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
                    {a.token_expired
                      ? "Token expired — reconnect required"
                      : a.is_active
                        ? "Connected (encrypted token)"
                        : "Disconnected"}
                    {a.followers_count > 0 && `· ${a.followers_count.toLocaleString()} followers`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700"
                    onClick={() => sync.mutate(a.id)}
                    disabled={sync.isPending}
                  >
                    <RefreshCw size={14} className={sync.isPending ? "animate-spin" : ""} />
                    Sync
                  </button>
                  <button
                    className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    onClick={() => {
                      if (confirm("Disconnect this Instagram account?")) remove.mutate(a.id);
                    }}
                  >
                    <Unlink size={14} />
                    Disconnect
                  </button>
                </div>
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
                Connections are never simulated. Click Connect Instagram after configuring your Meta App credentials to authorize a live professional account.
              </p>
            </div>
          )}
        </Card>

        <Card title="Connection requirements">
          <div className="space-y-4 text-sm">
            <div className="flex gap-3">
              <ShieldCheck className="shrink-0 text-brand-600" size={19} />
              <div>
                <p className="font-semibold">Professional account</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Requires an Instagram Business or Creator account eligible for Meta Messaging APIs.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <ShieldCheck className="shrink-0 text-brand-600" size={19} />
              <div>
                <p className="font-semibold">Encrypted token storage</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  OAuth access tokens are encrypted with Fernet at rest in PostgreSQL and never returned to the browser.
                </p>
              </div>
            </div>
            {status.data?.missing_env?.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-bold">Pending external secrets:</p>
                <ul className="mt-1.5 list-disc pl-4 font-mono">
                  {status.data.missing_env.map((v: string) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <p className="font-semibold">Webhook endpoint:</p>
              <p className="mt-1 break-all font-mono">/api/v1/webhooks/instagram/</p>
            </div>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
