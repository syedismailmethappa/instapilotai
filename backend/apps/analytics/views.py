from datetime import timedelta
from django.db.models import Sum
from django.utils import timezone
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.ai.models import AISettings, AIUsageLog
from apps.ai.services import is_ai_configured
from apps.automation.models import AutomationLog, AutomationRule, CommentReply
from apps.billing.models import Subscription
from apps.common.permissions import IsOrgMember, get_active_org_id
from apps.conversations.models import Conversation, Message
from apps.instagram.models import InstagramAccount
from apps.organizations.models import Organization
from apps.webhooks.models import WebhookEvent
from apps.accounts.models import User


class AnalyticsOverviewView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        connected_qs = InstagramAccount.objects.filter(organization_id=org_id, status="connected")
        active_accounts = connected_qs.count()
        webhook_subscribed_accounts = connected_qs.filter(webhook_subscribed=True).count()
        total_conversations = Conversation.objects.filter(organization_id=org_id).count()
        incoming_messages = Message.objects.filter(conversation__organization_id=org_id, direction="incoming").count()
        automated_messages = Message.objects.filter(
            conversation__organization_id=org_id, sender_type="ai", ai_suggestion_status__in=("", "approved")
        ).count()
        active_rules = AutomationRule.objects.filter(organization_id=org_id, is_active=True).count()
        active_dm_rules = AutomationRule.objects.filter(
            organization_id=org_id,
            is_active=True,
            trigger_type__in=("keyword", "dm_incoming", "welcome"),
        ).count()
        ai_requests = AIUsageLog.objects.filter(organization_id=org_id).count()

        ai_cfg, _ = AISettings.objects.get_or_create(organization_id=org_id)
        gemini_configured = is_ai_configured()
        auto_mode_confirmed = bool(ai_cfg.auto_mode_confirmed_at)
        recent_failures_qs = AutomationLog.objects.filter(
            organization_id=org_id,
            status="failed",
            created_at__gte=timezone.now() - timedelta(hours=24),
        )
        recent_failures = recent_failures_qs.count()
        recent_failures_detail = list(
            recent_failures_qs.values("id", "action", "detail", "created_at")[:5]
        )

        blockers: list[str] = []
        if active_accounts == 0:
            blockers.append("No connected Instagram Professional account.")
        elif webhook_subscribed_accounts == 0:
            blockers.append("Connected Instagram account is not subscribed to Meta webhooks.")
        if not gemini_configured:
            blockers.append("GEMINI_API_KEY is not configured on the backend server.")
        if ai_cfg.automation_mode == "off":
            blockers.append("AI automation mode is set to Off.")
        elif ai_cfg.automation_mode == "suggest":
            blockers.append("AI is in Suggest Mode (saves drafts only). Switch to Auto Mode and confirm to reply automatically.")
        elif ai_cfg.automation_mode == "auto" and not auto_mode_confirmed:
            blockers.append("Auto Mode requires explicit confirmation in AI Settings before sending replies.")

        auto_reply_status = {
            "active": len(blockers) == 0,
            "automation_mode": ai_cfg.automation_mode,
            "auto_mode_confirmed": auto_mode_confirmed,
            "gemini_configured": gemini_configured,
            "connected_accounts": active_accounts,
            "webhook_subscribed_accounts": webhook_subscribed_accounts,
            "active_dm_rules": active_dm_rules,
            "recent_failures": recent_failures,
            "recent_failures_detail": recent_failures_detail,
            "blockers": blockers,
        }

        recent_convs = [
            {
                "id": str(c.id),
                "customer_display_name": c.customer_name or (f"@{c.customer_username}" if c.customer_username else c.customer_ig_id),
                "last_message_preview": c.last_message_preview,
                "unread_count": c.unread_count,
                "last_message_at": c.last_message_at,
            }
            for c in Conversation.objects.filter(organization_id=org_id)[:6]
        ]
        recent_activity = list(
            AutomationLog.objects.filter(organization_id=org_id).values("id", "action", "detail", "status", "created_at")[:8]
        )
        return Response(
            {
                "active_instagram_accounts": active_accounts,
                "total_conversations": total_conversations,
                "incoming_messages": incoming_messages,
                "automated_messages": automated_messages,
                "active_rules": active_rules,
                "ai_requests": ai_requests,
                "auto_reply_status": auto_reply_status,
                "recent_conversations": recent_convs,
                "recent_activity": recent_activity,
            }
        )


class AnalyticsUsageView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        days = min(max(int(request.query_params.get("days", "30") or 30), 1), 365)
        since = timezone.now() - timedelta(days=days)

        msgs = Message.objects.filter(conversation__organization_id=org_id, sent_at__gte=since)
        incoming = msgs.filter(direction="incoming").count()
        outgoing = msgs.filter(direction="outgoing").count()
        ai_suggestions = msgs.filter(ai_suggestion_status="pending").count()
        approved_suggestions = msgs.filter(ai_suggestion_status="approved").count()
        ai_replies = msgs.filter(sender_type="ai", ai_suggestion_status="").count()

        ai_logs = AIUsageLog.objects.filter(organization_id=org_id, created_at__gte=since)
        agg = ai_logs.aggregate(inp=Sum("input_tokens"), out=Sum("output_tokens"))
        auto_logs = AutomationLog.objects.filter(organization_id=org_id, created_at__gte=since)
        comments_replied = CommentReply.objects.filter(organization_id=org_id, created_at__gte=since).count()

        return Response(
            {
                "total_messages": incoming + outgoing,
                "incoming_messages": incoming,
                "outgoing_messages": outgoing,
                "ai_calls": ai_logs.count(),
                "ai_suggestions": ai_suggestions,
                "approved_suggestions": approved_suggestions,
                "ai_replies": ai_replies,
                "ai_failed_calls": ai_logs.filter(status="error").count(),
                "automation_succeeded": auto_logs.filter(status="succeeded").count(),
                "automation_failed": auto_logs.filter(status="failed").count(),
                "comment_replied": comments_replied,
                "input_tokens": agg["inp"] or 0,
                "output_tokens": agg["out"] or 0,
            }
        )


class AnalyticsConversationsView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        qs = Conversation.objects.filter(organization_id=org_id)
        human_replies = Message.objects.filter(conversation__organization_id=org_id, sender_type="agent").count()
        return Response(
            {
                "open": qs.filter(status="open").count(),
                "resolved": qs.filter(status="resolved").count(),
                "total": qs.count(),
                "human_replies": human_replies,
            }
        )


class AdminOverviewView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, _request):
        return Response(
            {
                "organizations": Organization.objects.count(),
                "users": User.objects.count(),
                "active_subscriptions": Subscription.objects.filter(status__in=("trialing", "active")).count(),
                "webhook_events": WebhookEvent.objects.count(),
            }
        )


class AdminOrganizationsView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, _request):
        orgs = Organization.objects.select_related("subscription").order_by("-created_at")[:100]
        return Response(
            [
                {
                    "id": str(o.id),
                    "name": o.name,
                    "slug": o.slug,
                    "status": o.subscription.status if hasattr(o, "subscription") and o.subscription else "trialing",
                    "created_at": o.created_at,
                }
                for o in orgs
            ]
        )
