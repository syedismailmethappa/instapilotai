import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Mail, Send, Trash2, UserPlus, Users } from "lucide-react";
import api from "../../services/api";
import {
  Avatar,
  Badge,
  Button,
  ChartCard,
  ConfirmationDialog,
  EmptyState,
  IconButton,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
} from "../../components/ui";
import { useToast } from "../../components/ui/ToastContext";

export default function TeamPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const team = useQuery({
    queryKey: ["team"],
    queryFn: async () => (await api.get("/organizations/team/")).data,
  });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("agent");
  const [removeTarget, setRemoveTarget] = useState<{ id: string; email: string } | null>(null);

  const invite = useMutation({
    mutationFn: () => api.post("/organizations/team/invite/", { email, role }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["team"] });
      setEmail("");
      toast({
        title: "Invitation sent",
        description: res.data?.detail || "Invitation created.",
        variant: "success",
      });
    },
    onError: (ex: any) => {
      toast({
        title: "Unable to send invitation",
        description: ex.response?.data?.detail || "Please check the email address and try again.",
        variant: "error",
      });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/organizations/team/${id}/`),
    onSuccess: () => {
      const removedEmail = removeTarget?.email;
      setRemoveTarget(null);
      qc.invalidateQueries({ queryKey: ["team"] });
      toast({ title: "Team member removed", description: removedEmail, variant: "success" });
    },
    onError: (ex: any) => {
      toast({
        title: "Failed to remove member",
        description: ex.response?.data?.detail || "Please try again.",
        variant: "error",
      });
    },
  });

  const memberList: any[] = Array.isArray(team.data) ? team.data : [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1320px] space-y-6"
    >
      <PageHeader
        title="Team"
        description="Invite teammates and manage organization role-based access."
        action={
          <Button onClick={() => document.getElementById("invite-email")?.focus()}>
            <UserPlus size={15} />
            Invite member
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
        <ChartCard
          title="Send invitation"
          subtitle="Invite an agent or administrator to collaborate in your workspace."
        >
          <div className="space-y-4">
            <label className="block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
              <span>Email address</span>
              <div className="relative mt-1.5">
                <Mail
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#69907A] dark:text-[#8CB39B]"
                />
                <Input
                  id="invite-email"
                  type="email"
                  className="pl-9"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="teammate@company.com"
                />
              </div>
            </label>
            <label className="block text-xs font-medium text-[#0F2417] dark:text-[#F2FAF4]">
              <span>Role</span>
              <Select
                className="mt-1.5"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="agent">Agent — manage conversations</option>
                <option value="admin">Admin — manage workspace</option>
              </Select>
            </label>
            <Button
              className="w-full"
              disabled={!email.trim()}
              loading={invite.isPending}
              onClick={() => invite.mutate()}
            >
              <Send size={14} />
              Send invitation
            </Button>
          </div>
        </ChartCard>

        <ChartCard title="Team members & pending invitations">
          {team.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : memberList.length ? (
            <div className="divide-y divide-[#DCE9E0] dark:divide-[#1E3A2A]">
              {memberList.map((m: any) => {
                const displayEmail = m.user?.email || m.email || "Unknown";
                const statusLabel = m.status || (m.is_active ? "active" : "inactive");
                return (
                  <div key={m.id} className="flex items-center gap-3.5 py-3.5">
                    <Avatar name={displayEmail} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#0F2417] dark:text-[#F2FAF4]">
                        {displayEmail}
                      </p>
                      <p className="mt-0.5 text-xs capitalize text-[#69907A] dark:text-[#8CB39B]">
                        {m.role}
                      </p>
                    </div>
                    <Badge
                      tone={
                        statusLabel === "invited"
                          ? "warning"
                          : statusLabel === "active"
                            ? "success"
                            : "neutral"
                      }
                      className="capitalize"
                    >
                      {statusLabel}
                    </Badge>
                    {m.role !== "owner" && (
                      <IconButton
                        size="sm"
                        label={`Remove ${displayEmail}`}
                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/15"
                        onClick={() => setRemoveTarget({ id: m.id, email: displayEmail })}
                      >
                        <Trash2 size={14} />
                      </IconButton>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Users}
              title="No team members found"
              description="Send an invitation to add teammates to this workspace."
            />
          )}
        </ChartCard>
      </div>

      <ConfirmationDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeTarget && remove.mutate(removeTarget.id)}
        title="Remove team member"
        description={`Are you sure you want to remove ${removeTarget?.email || "this member"} from the workspace?`}
        confirmLabel="Remove"
        loading={remove.isPending}
      />
    </motion.div>
  );
}
