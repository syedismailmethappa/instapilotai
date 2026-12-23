from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.ai.models import AISettings, AIUsageLog
from apps.ai.services import generate_reply
from apps.common.crypto import decrypt_secret
from apps.common.permissions import IsOrgMember, get_active_org_id
from apps.instagram.services import MetaAPIError, send_dm_message
from apps.knowledge.models import KnowledgeSource
from .models import Conversation, Message


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = [
            "id", "direction", "sender_type", "body",
            "ai_suggestion_status", "delivery_status", "sent_at",
        ]


class ConversationSerializer(serializers.ModelSerializer):
    customer_external_id = serializers.CharField(source="customer_ig_id", read_only=True)
    customer_display_name = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = [
            "id", "customer_ig_id", "customer_external_id", "customer_username",
            "customer_name", "customer_display_name", "customer_avatar_url",
            "last_message_preview", "last_message_at", "unread_count",
            "status", "ai_takeover_paused",
        ]

    def get_customer_display_name(self, obj):
        return obj.customer_name or (f"@{obj.customer_username}" if obj.customer_username else obj.customer_ig_id)


class ConversationListView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        qs = Conversation.objects.filter(organization_id=org_id)
        if str(request.query_params.get("unread", "")).lower() == "true":
            qs = qs.filter(unread_count__gt=0)
        search = (request.query_params.get("search") or request.query_params.get("q") or "").strip()
        if search:
            qs = qs.filter(
                Q(customer_username__icontains=search)
                | Q(customer_name__icontains=search)
                | Q(last_message_preview__icontains=search)
            )
        return Response({"results": ConversationSerializer(qs[:100], many=True).data})


class ConversationDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def patch(self, request, conversation_id):
        org_id = get_active_org_id(request)
        conv = Conversation.objects.filter(id=conversation_id, organization_id=org_id).first()
        if not conv:
            return Response({"detail": "Conversation not found."}, status=status.HTTP_404_NOT_FOUND)
        new_status = request.data.get("status")
        if new_status in ("open", "resolved"):
            conv.status = new_status
            conv.save(update_fields=["status"])
        return Response(ConversationSerializer(conv).data)


class ConversationMessagesView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request, conversation_id):
        org_id = get_active_org_id(request)
        conv = Conversation.objects.filter(id=conversation_id, organization_id=org_id).first()
        if not conv:
            return Response({"detail": "Conversation not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response({"results": MessageSerializer(conv.messages.all(), many=True).data})

    def post(self, request, conversation_id):
        org_id = get_active_org_id(request)
        conv = Conversation.objects.filter(id=conversation_id, organization_id=org_id).select_related("instagram_account").first()
        if not conv:
            return Response({"detail": "Conversation not found."}, status=status.HTTP_404_NOT_FOUND)
        text = (request.data.get("body") or "").strip()
        if not text:
            return Response({"detail": "Message text is required."}, status=status.HTTP_400_BAD_REQUEST)
        delivery_status = "stored"
        external_message_id = ""
        if conv.instagram_account and conv.instagram_account.status == "connected":
            token = decrypt_secret(conv.instagram_account.encrypted_access_token)
            if not token:
                conv.instagram_account.status = "expired"
                conv.instagram_account.save(update_fields=["status"])
                return Response(
                    {"detail": "Instagram access token is unavailable or expired. Please reconnect."},
                    status=status.HTTP_401_UNAUTHORIZED,
                )
            try:
                res = send_dm_message(token, conv.instagram_account.ig_user_id, conv.customer_ig_id, text)
                external_message_id = str(res.get("message_id") or "")
                delivery_status = "delivered"
            except MetaAPIError as exc:
                if exc.is_token_invalid:
                    conv.instagram_account.status = "expired"
                    conv.instagram_account.save(update_fields=["status"])
                    return Response(
                        {"detail": "Instagram access token expired or revoked. Please reconnect."},
                        status=status.HTTP_401_UNAUTHORIZED,
                    )
                err_status = status.HTTP_403_FORBIDDEN if exc.is_permission_error else status.HTTP_502_BAD_GATEWAY
                return Response({"detail": f"Instagram delivery failed: {exc.message}"}, status=err_status)
            except Exception as exc:
                return Response({"detail": f"Instagram delivery failed: {exc}"}, status=status.HTTP_502_BAD_GATEWAY)
        msg = Message.objects.create(
            conversation=conv,
            external_message_id=external_message_id,
            sender_type="agent",
            direction="outgoing",
            body=text,
            delivery_status=delivery_status,
        )
        conv.last_message_preview = text[:200]
        conv.last_message_at = timezone.now()
        conv.save(update_fields=["last_message_preview", "last_message_at"])
        return Response(MessageSerializer(msg).data, status=status.HTTP_201_CREATED)


class ConversationSuggestView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def post(self, request, conversation_id):
        org_id = get_active_org_id(request)
        conv = Conversation.objects.filter(id=conversation_id, organization_id=org_id).first()
        if not conv:
            return Response({"detail": "Conversation not found."}, status=status.HTTP_404_NOT_FOUND)
        last_customer = conv.messages.filter(sender_type="customer").order_by("-sent_at").first()
        if not last_customer:
            return Response({"detail": "No customer message to reply to."}, status=status.HTTP_400_BAD_REQUEST)
        ai_cfg, _ = AISettings.objects.get_or_create(organization_id=org_id)
        snippets = list(KnowledgeSource.objects.filter(organization_id=org_id, is_active=True).values_list("content", flat=True)[:5])
        history = [f"{m.sender_type}: {m.body}" for m in conv.messages.order_by("-sent_at")[:8]]
        history.reverse()
        try:
            result = generate_reply(ai_cfg, last_customer.body, snippets, history)
        except RuntimeError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        AIUsageLog.objects.create(
            organization_id=org_id,
            model=result["model"],
            operation="suggest",
            input_tokens=result["input_tokens"],
            output_tokens=result["output_tokens"],
            latency_ms=result["latency_ms"],
            status="success",
        )
        draft = Message.objects.create(
            conversation=conv,
            sender_type="ai",
            direction="outgoing",
            body=result["reply"],
            ai_suggestion_status="pending",
            delivery_status="draft",
        )
        return Response({"suggestion": result["reply"], "message_id": str(draft.id), "mode": ai_cfg.automation_mode})


class ConversationApproveSuggestionView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def post(self, request, conversation_id, message_id):
        org_id = get_active_org_id(request)
        msg = Message.objects.filter(
            id=message_id, conversation_id=conversation_id, conversation__organization_id=org_id, ai_suggestion_status="pending"
        ).first()
        if not msg:
            return Response({"detail": "Pending suggestion not found."}, status=status.HTTP_404_NOT_FOUND)
        msg.ai_suggestion_status = "approved"
        msg.save(update_fields=["ai_suggestion_status"])
        return Response({"detail": "Suggestion approved.", "id": str(msg.id)})


class ConversationTakeoverView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def post(self, request, conversation_id):
        org_id = get_active_org_id(request)
        conv = Conversation.objects.filter(id=conversation_id, organization_id=org_id).first()
        if not conv:
            return Response({"detail": "Conversation not found."}, status=status.HTTP_404_NOT_FOUND)
        resume = bool(request.data.get("resume", False))
        conv.ai_takeover_paused = not resume
        conv.save(update_fields=["ai_takeover_paused"])
        return Response({"ai_takeover_paused": conv.ai_takeover_paused})


class ConversationMarkReadView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def post(self, request, conversation_id):
        org_id = get_active_org_id(request)
        updated = Conversation.objects.filter(id=conversation_id, organization_id=org_id).update(unread_count=0)
        if not updated:
            return Response({"detail": "Conversation not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response({"unread_count": 0})
