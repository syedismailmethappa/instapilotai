import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Building2, Save, ShieldCheck, Users } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import {
  Badge,
  Button,
  ChartCard,
  DataTable,
  EmptyState,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
  Tabs,
  Textarea,
} from "../../components/ui";
import { useToast } from "../../components/ui/ToastContext";

export default function SettingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState<"organization" | "profile" | "notifications" | "security">("organization");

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
      toast({ title: "Settings saved", description: "Persisted to PostgreSQL.", variant: "success" });
      qc.invalidateQueries({ queryKey: ["organization"] });
    },
    onError: (ex: any) =>
      toast({
        title: "Unable to save settings",
        description: ex.response?.data?.detail || "Please try again.",
        variant: "error",
      }),
  });

  const saveProfile = useMutation({
    mutationFn: () => api.patch("/auth/me/", { display_name: displayName }),
    onSuccess: async () => {
      await refreshUser();
      toast({ title: "Profile updated", variant: "success" });
    },
    onError: (ex: any) =>
      toast({
        title: "Unable to update profile",
        description: ex.response?.data?.detail || "Please try again.",
        variant: "error",
      }),
  });

  const changePw = useMutation({
    mutationFn: () => api.post("/auth/change-password/", pwForm),
    onSuccess: () => {
      setPwForm({ current_password: "", new_password: "" });
      toast({ title: "Password updated securely", variant: "success" });
    },
    onError: (ex: any) =>
      toast({
        title: "Unable to change password",
        description: ex.response?.data?.detail || "Verify your current password and try again.",
        variant: "error",
      }),
  });

  const auditRows: any[] = Array.isArray(audit.data) ? audit.data : [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1320px] space-y-6"
    >
      <PageHeader
        title="Settings"
        description="Manage organization details, profile, notifications, and security audit logs."
        action={
          <Tabs
            layoutId="settings-tabs"
            active={tab}
            onChange={setTab}
            tabs={[
              { id: "organization", label: "Organization" },
              { id: "profile", label: "Profile" },
              { id: "notifications", label: "Notifications" },
              { id: "security", label: "Security" },
            ]}
          />
        }
      />

      {tab === "organization" && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <ChartCard title="Organization profile">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
                <span>Organization name</span>
                <Input
                  className="mt-1.5"
                  value={form.name || ""}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <label className="block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
                <span>Brand name</span>
                <Input
                  className="mt-1.5"
                  value={form.brand_name || ""}
                  onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
                />
              </label>
              <label className="block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
                <span>Website</span>
                <Input
                  className="mt-1.5"
                  value={form.website || ""}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="https://example.com"
                />
              </label>
              <label className="block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
                <span>Timezone</span>
                <Select
                  className="mt-1.5"
                  value={form.timezone || "UTC"}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                >
                  <option value="UTC">UTC</option>
                  <option value="Asia/Kolkata">Asia/Kolkata</option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="Europe/London">Europe/London</option>
                </Select>
              </label>
            </div>
            <label className="mt-4 block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
              <span>Business description</span>
              <Textarea
                className="mt-1.5"
                rows={3}
                value={form.description || ""}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </label>
            <div className="mt-5">
              <Button loading={saveOrg.isPending} onClick={() => saveOrg.mutate()}>
                <Save size={15} />
                Save changes
              </Button>
            </div>
          </ChartCard>

          <ChartCard title="Workspace">
            <div className="text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-[#ECFDF3] text-[#16A34A] dark:bg-[#16A34A]/15 dark:text-[#4ADE80]">
                <Building2 size={22} />
              </span>
              <p className="mt-4 text-sm font-semibold text-[#0F2417] dark:text-[#F2FAF4]">
                {form.name || "Your organization"}
              </p>
              <div className="mt-2">
                <Badge tone="violet" className="capitalize">
                  {user?.role || "member"}
                </Badge>
              </div>
              <Link to="/app/team" className="mt-5 block">
                <Button variant="secondary" size="sm" className="w-full">
                  <Users size={14} />
                  Manage team
                </Button>
              </Link>
            </div>
          </ChartCard>
        </div>
      )}

      {tab === "profile" && (
        <div className="grid gap-5 md:grid-cols-2">
          <ChartCard title="Your profile">
            <div className="space-y-4">
              <label className="block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
                <span>Email address</span>
                <Input className="mt-1.5" value={user?.email || ""} disabled />
              </label>
              <label className="block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
                <span>Display name</span>
                <Input
                  className="mt-1.5"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </label>
              <Button loading={saveProfile.isPending} onClick={() => saveProfile.mutate()}>
                <Save size={15} />
                Save profile
              </Button>
            </div>
          </ChartCard>

          <ChartCard title="Change password">
            <div className="space-y-4">
              <label className="block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
                <span>Current password</span>
                <Input
                  type="password"
                  className="mt-1.5"
                  value={pwForm.current_password}
                  onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
                />
              </label>
              <label className="block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
                <span>New password (min 8 chars)</span>
                <Input
                  type="password"
                  className="mt-1.5"
                  value={pwForm.new_password}
                  onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
                />
              </label>
              <Button
                loading={changePw.isPending}
                disabled={!pwForm.current_password || pwForm.new_password.length < 8}
                onClick={() => changePw.mutate()}
              >
                Update password
              </Button>
            </div>
          </ChartCard>
        </div>
      )}

      {tab === "notifications" && (
        <ChartCard
          title="Notification preferences"
          subtitle="Choose which workspace events trigger in-app notifications."
        >
          <div className="space-y-2.5">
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
                  className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#DCE9E0] bg-[#F3F8F5]/50 p-3.5 text-sm text-[#0F2417] transition hover:border-[#BBF7D0] dark:border-[#1E3A2A] dark:bg-[#040B07]/50 dark:text-[#F2FAF4]"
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
                    className="h-4 w-4 rounded border-[#C5DACD] text-[#16A34A] focus:ring-[#16A34A]"
                  />
                </label>
              );
            })}
            <div className="pt-2">
              <Button loading={saveOrg.isPending} onClick={() => saveOrg.mutate()}>
                <Save size={15} />
                Save preferences
              </Button>
            </div>
          </div>
        </ChartCard>
      )}

      {tab === "security" && (
        <ChartCard
          title="Audit logs"
          subtitle="Security and configuration events recorded for your organization."
        >
          {audit.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : (
            <DataTable
              rows={auditRows}
              columns={[
                {
                  key: "action",
                  header: "Event",
                  render: (a: any) => (
                    <span className="font-mono text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
                      {a.action}
                    </span>
                  ),
                },
                {
                  key: "actor",
                  header: "Actor",
                  render: (a: any) => (
                    <span className="text-xs text-[#69907A] dark:text-[#8CB39B]">
                      {a.actor_email || "System"}
                    </span>
                  ),
                },
                {
                  key: "resource_type",
                  header: "Resource",
                  render: (a: any) => <Badge tone="neutral">{a.resource_type}</Badge>,
                },
                {
                  key: "created_at",
                  header: "Timestamp",
                  align: "right",
                  render: (a: any) => (
                    <span className="font-mono text-xs tabular-nums text-[#69907A] dark:text-[#8CB39B]">
                      {a.created_at ? new Date(a.created_at).toLocaleString() : "—"}
                    </span>
                  ),
                },
              ]}
              empty={
                <EmptyState
                  icon={ShieldCheck}
                  title="No audit events found"
                  description="No security audit events recorded yet, or admin role is required to view them."
                />
              }
            />
          )}
        </ChartCard>
      )}
    </motion.div>
  );
}
