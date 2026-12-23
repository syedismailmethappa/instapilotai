from django.conf import settings
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.audit.services import record_audit
from apps.common.permissions import IsOrgAdminOrOwner, IsOrgMember, get_active_org_id, get_membership
from apps.knowledge.models import KnowledgeSource
from .models import AISettings, AIUsageLog
from .services import generate_reply


class AISettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = AISettings
        fields = [
            "model", "automation_mode", "auto_mode_confirmed_at", "business_name",
            "business_description", "tone", "reply_length", "language", "system_prompt",
            "custom_instructions", "restricted_topics", "updated_at",
        ]
        read_only_fields = ["auto_mode_confirmed_at", "updated_at"]


class AISettingsView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        ai_cfg, _ = AISettings.objects.get_or_create(organization_id=org_id)
        data = AISettingsSerializer(ai_cfg).data
        data["gemini_configured"] = bool(settings.GEMINI_API_KEY)
        return Response(data)

    def patch(self, request):
        membership = get_membership(request)
        if membership.role not in ("owner", "admin"):
            return Response({"detail": "Admin permissions required."}, status=status.HTTP_403_FORBIDDEN)
        ai_cfg, _ = AISettings.objects.get_or_create(organization=membership.organization)
        requested_mode = request.data.get("automation_mode")
        confirm_auto = bool(request.data.get("confirm_auto_mode", False))
        if requested_mode == "auto" and not confirm_auto and not ai_cfg.auto_mode_confirmed_at:
            return Response(
                {"detail": "Auto Mode requires explicit confirmation before activation."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = AISettingsSerializer(ai_cfg, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        saved = serializer.save()
        if requested_mode == "auto" and confirm_auto and not saved.auto_mode_confirmed_at:
            saved.auto_mode_confirmed_at = timezone.now()
            saved.save(update_fields=["auto_mode_confirmed_at"])
        record_audit(membership.organization, request.user, "ai.settings.update", "ai_settings", str(saved.id), {"automation_mode": saved.automation_mode})
        data = AISettingsSerializer(saved).data
        data["gemini_configured"] = bool(settings.GEMINI_API_KEY)
        return Response(data)


class AITestView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def post(self, request):
        message = (request.data.get("message") or "").strip()
        if not message:
            return Response({"detail": "Message is required."}, status=status.HTTP_400_BAD_REQUEST)
        membership = get_membership(request)
        ai_cfg, _ = AISettings.objects.get_or_create(organization=membership.organization)
        snippets = list(
            KnowledgeSource.objects.filter(organization=membership.organization, is_active=True)
            .values_list("content", flat=True)[:5]
        )
        try:
            result = generate_reply(ai_cfg, message, snippets)
        except RuntimeError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except Exception as exc:
            AIUsageLog.objects.create(organization=membership.organization, model=ai_cfg.model, operation="test", status="error")
            return Response({"detail": f"Gemini API error: {exc}"}, status=status.HTTP_502_BAD_GATEWAY)
        AIUsageLog.objects.create(
            organization=membership.organization,
            model=result["model"],
            operation="test",
            input_tokens=result["input_tokens"],
            output_tokens=result["output_tokens"],
            latency_ms=result["latency_ms"],
            status="success",
        )
        return Response(result)
