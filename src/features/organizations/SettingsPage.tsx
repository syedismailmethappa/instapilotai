import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, AlertTriangle, Save, ShieldCheck } from "lucide-react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import PageShell, { Card, Field, inputClass, buttonClass } from "../../components/PageShell";

export default function SettingsPage() {
  const qc = useQueryClient();
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState<"organization" | "profile" | "notifications" | "security">("organization");
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const org = useQuery({
    queryKey: ["organization"],
    queryFn: async () => (await api.get("/organizations/current/")).data,
  });
  const audit = useQuery({
    queryKey: ["audit-logs"],
    queryFn: async () => (await api.get("/audit/")).data,
    enabled: tab === "security",
  });

  const [form, setForm] = useState<any>({});
  const [displayName, setDisplayName] = useState(user?.display_name || "");
  const [pwForm, setPwForm] = useState({ current_password: "", new_password: "" });

  useEffect(() => {
    if (org.data) setForm(org.data);
  }, [org.data]);

  const saveOrg = useMutation({
    mutationFn: () =>
      api.patch("/organizations/current/", {
        name: form.name,
        brand_name: form.brand_name,
        description: form.description,
        website: form.website,
        timezone: form.timezone,
        comment_automation_enabled: form.comment_automation_enabled,
        notification_preferences: form.notification_preferences,
      }),
    onSuccess: () => {
      setBanner({ type: "success", text: "Settings saved to PostgreSQL." });
      qc.invalidateQueries({ queryKey: ["organization"] });
    },
    onError: (ex: any) =>
      setBanner({ type: "error", text: ex.response?.data?.detail || "Unable to save settings." }),
  });

  const saveProfile = useMutation({
    mutationFn: () => api.patch("/auth/me/", { display_name: displayName }),
    onSuccess: async () => {
      await refreshUser();
      setBanner({ type: "success", text: "Profile updated." });
    },
    onError: (ex: any) =>
      setBanner({ type: "error", text: ex.response?.data?.detail || "Unable to update profile." }),
  });

  const changePw = useMutation({
    mutationFn: () => api.post("/auth/change-password/", pwForm),
    onSuccess: () => {
      setPwForm({ current_password: "", new_password: "" });
      setBanner({ type: "success", text: "Password changed securely." });
    },
    onError: (ex: any) =>
      setBanner({ type: "error", text: ex.response?.data?.detail || "Unable to change password." }),
  });

  return (
    <PageShell
      title="Settings"
      description="Manage organization details, profile, notifications, and security logs."
      action={
        <div className="flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900">
          {(["organization", "profile", "notifications", "security"] as const).map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setBanner(null);
              }}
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
      {banner && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${
            banner.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {banner.type === "error" ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          <span>{banner.text}</span>
        </div>
      )}

      {tab === "organization" && (
        <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
          <Card title="Organization profile">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Organization name">
                <input
                  className={inputClass}
                  value={form.name || ""}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field label="Brand name">
                <input
                  className={inputClass}
                  value={form.brand_name || ""}
                  onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
                />
              </Field>
              <Field label="Website">
                <input
                  className={inputClass}
                  value={form.website || ""}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="https://example.com"
                />
              </Field>
              <Field label="Timezone">
                <select
                  className={inputClass}
                  value={form.timezone || "UTC"}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                >
                  <option value="UTC">UTC</option>
                  <option value="Asia/Kolkata">Asia/Kolkata</option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="Europe/London">Europe/London</option>
                </select>
              </Field>
            </div>
            <div className="mt-4">
              <Field label="Business description">
                <textarea
                  className={inputClass}
                  rows={3}
                  value={form.description || ""}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </Field>
            </div>
            <button
              className={`${buttonClass} mt-5`}
              onClick={() => saveOrg.mutate()}
              disabled={saveOrg.isPending}
            >
              <Save size={16} />
              {saveOrg.isPending ? "Saving…" : "Save changes"}
            </button>
          </Card>
          <Card title="Workspace">
            <div className="text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-100 to-violet-200 text-brand-700">
                <Building2 size={24} />
              </span>
              <p className="mt-4 text-sm font-bold">{form.name || "Your organization"}</p>
              <p className="mt-1 text-xs capitalize text-slate-500">Role: {user?.role || "member"}</p>
            </div>
          </Card>
        </div>
      )}

      {tab === "profile" && (
        <div className="grid gap-5 md:grid-cols-2">
          <Card title="Your profile">
            <div className="space-y-4">
              <Field label="Email address">
                <input className={inputClass} value={user?.email || ""} disabled />
              </Field>
              <Field label="Display name">
                <input
                  className={inputClass}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </Field>
              <button
                className={buttonClass}
                onClick={() => saveProfile.mutate()}
                disabled={saveProfile.isPending}
              >
                Save profile
              </button>
            </div>
          </Card>
          <Card title="Change password">
            <div className="space-y-4">
              <Field label="Current password">
                <input
                  type="password"
                  className={inputClass}
                  value={pwForm.current_password}
                  onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
                />
              </Field>
              <Field label="New password (min 8 chars)">
                <input
                  type="password"
                  className={inputClass}
                  value={pwForm.new_password}
                  onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
                />
              </Field>
              <button
                className={buttonClass}
                onClick={() => changePw.mutate()}
                disabled={!pwForm.current_password || pwForm.new_password.length < 8 || changePw.isPending}
              >
                Update password
              </button>
            </div>
          </Card>
        </div>
      )}

      {tab === "notifications" && (
        <Card title="Notification preferences">
          <div className="space-y-3">
            {[
              ["instagram_events", "Instagram account connections & token alerts"],
              ["new_conversations", "New incoming DM conversations"],
              ["automation_failures", "Automation rule execution failures"],
              ["billing_alerts", "Trial expiration & billing status alerts"],
              ["ai_errors", "Gemini AI generation errors"],
            ].map(([key, label]) => {
              const prefs = form.notification_preferences || {};
              return (
                <label
                  key={key}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5 text-sm dark:border-slate-700"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[key])}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        notification_preferences: { ...prefs, [key]: e.target.checked },
                      })
                    }
                  />
                </label>
              );
            })}
            <button
              className={`${buttonClass} mt-2`}
              onClick={() => saveOrg.mutate()}
              disabled={saveOrg.isPending}
            >
              Save preferences
            </button>
          </div>
        </Card>
      )}

      {tab === "security" && (
        <Card title="Audit logs">
          {audit.data?.length ? (
            <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {audit.data.map((a: any) => (
                <div key={a.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-semibold">{a.action}</p>
                    <p className="text-xs text-slate-500">
                      {a.actor_email || "System"} · {a.resource_type}
                    </p>
                  </div>
                  <span className="text-xs text-slate-400">
                    {new Date(a.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-slate-500">
              <ShieldCheck className="mx-auto mb-2 text-slate-300" size={32} />
              No security audit events found (or requires admin role).
            </div>
          )}
        </Card>
      )}
    </PageShell>
  );
}
