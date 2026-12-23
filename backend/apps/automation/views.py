from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.common.permissions import IsOrgMember, get_active_org_id, get_membership
from .models import AutomationLog, AutomationRule, CommentReply


def match_rule(rule: AutomationRule, text: str) -> bool:
    cleaned = (text or "").strip().lower()
    keywords = [k.strip().lower() for k in (rule.keyword or "").split(",") if k.strip()]
    if not keywords:
        return True
    if rule.match_mode == "exact":
        return any(cleaned == k for k in keywords)
    if rule.match_mode == "starts_with":
        return any(cleaned.startswith(k) for k in keywords)
    return any(k in cleaned for k in keywords)


class AutomationRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = AutomationRule
        fields = [
            "id", "name", "trigger_type", "match_mode", "keyword", "static_response",
            "use_ai", "reply_channel", "priority", "is_active", "execution_count", "created_at",
        ]
        read_only_fields = ["id", "execution_count", "created_at"]


class RuleListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        rules = AutomationRule.objects.filter(organization_id=org_id)
        return Response(AutomationRuleSerializer(rules, many=True).data)

    def post(self, request):
        membership = get_membership(request)
        serializer = AutomationRuleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        rule = serializer.save(organization=membership.organization)
        return Response(AutomationRuleSerializer(rule).data, status=status.HTTP_201_CREATED)


class RuleDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def patch(self, request, rule_id):
        org_id = get_active_org_id(request)
        rule = AutomationRule.objects.filter(id=rule_id, organization_id=org_id).first()
        if not rule:
            return Response({"detail": "Rule not found."}, status=status.HTTP_404_NOT_FOUND)
        serializer = AutomationRuleSerializer(rule, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, rule_id):
        org_id = get_active_org_id(request)
        deleted, _ = AutomationRule.objects.filter(id=rule_id, organization_id=org_id).delete()
        if not deleted:
            return Response({"detail": "Rule not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)


class RuleTestView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def post(self, request, rule_id):
        org_id = get_active_org_id(request)
        rule = AutomationRule.objects.filter(id=rule_id, organization_id=org_id).first()
        if not rule:
            return Response({"detail": "Rule not found."}, status=status.HTTP_404_NOT_FOUND)
        sample = (request.data.get("message") or "").strip()
        matched = match_rule(rule, sample)
        source = "static_response" if rule.static_response else ("gemini_ai" if rule.use_ai else "none")
        preview = rule.static_response or ("Gemini AI would generate a context-aware reply." if rule.use_ai else "")
        AutomationLog.objects.create(
            organization_id=org_id,
            rule=rule,
            action="rule_tested",
            detail=f"{rule.name}: {'matched' if matched else 'no match'} for \"{sample[:80]}\"",
            status="succeeded",
        )
        return Response({"matched": matched, "source": source, "reply_preview": preview})


class AutomationLogsView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        logs = AutomationLog.objects.filter(organization_id=org_id).values(
            "id", "action", "detail", "status", "created_at"
        )[:100]
        return Response(list(logs))


class CommentRepliesView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        items = CommentReply.objects.filter(organization_id=org_id)[:100]
        return Response(
            [
                {
                    "id": str(c.id),
                    "commenterUsername": c.commenter_username,
                    "commentText": c.comment_text,
                    "status": c.status,
                    "publicReplySent": c.public_reply_sent,
                    "privateReplySent": c.private_reply_sent,
                    "created_at": c.created_at,
                }
                for c in items
            ]
        )
