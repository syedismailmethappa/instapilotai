import hashlib
import json
from django.conf import settings
from django.db import IntegrityError
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.ai.models import AISettings, AIUsageLog
from apps.ai.services import generate_reply
from apps.automation.models import AutomationLog, AutomationRule, CommentReply
from apps.automation.views import match_rule
from apps.common.crypto import decrypt_secret, verify_meta_signature
from apps.conversations.models import Conversation, Message
from apps.instagram.models import InstagramAccount
from apps.instagram.services import (
    MetaAPIError,
    send_dm_message,
    send_private_comment_reply,
    send_public_comment_reply,
)
from apps.knowledge.models import KnowledgeSource
from apps.notifications.services import create_notification
from .models import WebhookEvent


def _resolve_account_for_entry(entry: dict) -> InstagramAccount | None:
    candidate_ids = []
    entry_id = str(entry.get("id") or "").strip()
    if entry_id:
        candidate_ids.append(entry_id)
    for evt in entry.get("messaging") or []:
        rec_id = str((evt.get("recipient") or {}).get("id") or "").strip()
        if rec_id and rec_id not in candidate_ids:
            candidate_ids.append(rec_id)
    if not candidate_ids:
        return None
    for cid in candidate_ids:
        acc = (
            InstagramAccount.objects.filter(ig_user_id=cid, status="connected")
            .select_related("organization")
            .first()
        )
        if acc:
            return acc
    return None


def _process_instagram_event(payload: dict):
    for entry in payload.get("entry") or []:
        account = _resolve_account_for_entry(entry)
        if not account:
            continue
        ig_id = account.ig_user_id
        org = account.organization
        ai_cfg, _ = AISettings.objects.get_or_create(organization=org)
        token = decrypt_secret(account.encrypted_access_token)
        snippets = list(
            KnowledgeSource.objects.filter(organization=org, is_active=True).values_list("content", flat=True)[:5]
        )

        # Incoming DMs & postbacks
        for evt in entry.get("messaging") or []:
            msg_data = evt.get("message") or {}
            postback_data = evt.get("postback") or {}
            text = (msg_data.get("text") or postback_data.get("title") or postback_data.get("payload") or "").strip()
            mid = str(msg_data.get("mid") or postback_data.get("mid") or "").strip()
            sender_id = str((evt.get("sender") or {}).get("id") or "").strip()
            if not text or not sender_id or sender_id == ig_id or msg_data.get("is_echo"):
                continue

            conv, conv_created = Conversation.objects.get_or_create(
                organization=org,
                external_thread_id=f"{ig_id}:{sender_id}",
                defaults={
                    "instagram_account": account,
                    "customer_ig_id": sender_id,
                    "customer_username": sender_id,
                },
            )
            if not conv_created and conv.instagram_account_id != account.id:
                conv.instagram_account = account
                conv.save(update_fields=["instagram_account"])

            if mid and Message.objects.filter(conversation=conv, external_message_id=mid).exists():
                continue

            Message.objects.create(
                conversation=conv,
                external_message_id=mid,
                sender_type="customer",
                direction="incoming",
                body=text,
                delivery_status="received",
            )
            conv.last_message_preview = text[:200]
            conv.last_message_at = timezone.now()
            conv.unread_count += 1
            conv.save(update_fields=["last_message_preview", "last_message_at", "unread_count"])

            if conv.ai_takeover_paused or ai_cfg.automation_mode == "off":
                continue

            rules = AutomationRule.objects.filter(
                organization=org,
                is_active=True,
                trigger_type__in=("keyword", "dm_incoming", "welcome"),
            )
            matched_rule = next((r for r in rules if r.trigger_type != "keyword" or match_rule(r, text)), None)
            if not matched_rule:
                continue

            reply_text = matched_rule.static_response
            if not reply_text and matched_rule.use_ai and settings.GEMINI_API_KEY:
                try:
                    ai_res = generate_reply(ai_cfg, text, snippets)
                    reply_text = ai_res["reply"]
                    AIUsageLog.objects.create(
                        organization=org,
                        model=ai_res["model"],
                        operation="webhook_dm",
                        input_tokens=ai_res["input_tokens"],
                        output_tokens=ai_res["output_tokens"],
                        latency_ms=ai_res["latency_ms"],
                        status="success",
                    )
                except Exception as exc:
                    AutomationLog.objects.create(
                        organization=org,
                        rule=matched_rule,
                        action="ai_reply_failed",
                        detail=str(exc),
                        status="failed",
                    )
                    continue
            if not reply_text:
                continue

            if ai_cfg.automation_mode == "auto" and ai_cfg.auto_mode_confirmed_at and token:
                try:
                    send_dm_message(token, ig_id, sender_id, reply_text)
                    Message.objects.create(
                        conversation=conv,
                        sender_type="ai",
                        direction="outgoing",
                        body=reply_text,
                        delivery_status="delivered",
                    )
                    matched_rule.execution_count += 1
                    matched_rule.save(update_fields=["execution_count"])
                    AutomationLog.objects.create(
                        organization=org,
                        rule=matched_rule,
                        action="auto_dm_sent",
                        detail=f"Replied to {sender_id}",
                        status="succeeded",
                    )
                except MetaAPIError as exc:
                    if exc.is_token_invalid:
                        account.status = "expired"
                        account.save(update_fields=["status"])
                    AutomationLog.objects.create(
                        organization=org,
                        rule=matched_rule,
                        action="auto_dm_failed",
                        detail=exc.message,
                        status="failed",
                    )
                except Exception as exc:
                    AutomationLog.objects.create(
                        organization=org,
                        rule=matched_rule,
                        action="auto_dm_failed",
                        detail=str(exc),
                        status="failed",
                    )
            else:
                Message.objects.create(
                    conversation=conv,
                    sender_type="ai",
                    direction="outgoing",
                    body=reply_text,
                    ai_suggestion_status="pending",
                    delivery_status="draft",
                )
                AutomationLog.objects.create(
                    organization=org,
                    rule=matched_rule,
                    action="dm_suggested",
                    detail="Draft saved for manual approval (Suggest Mode)",
                    status="succeeded",
                )
                create_notification(
                    org,
                    "AI reply ready for review",
                    f"Drafted reply for {conv.customer_username or sender_id}.",
                    category="conversation",
                    action_url="/app/inbox",
                )

        # Incoming Comments (enforces 1 private reply per comment via unique external_comment_id)
        for change in entry.get("changes") or []:
            if change.get("field") != "comments":
                continue
            val = change.get("value") or {}
            comment_id = str(val.get("id") or "").strip()
            comment_text = (val.get("text") or "").strip()
            username = (val.get("from") or {}).get("username", "")
            if not comment_id or not comment_text:
                continue
            reply_obj, created = CommentReply.objects.get_or_create(
                external_comment_id=comment_id,
                defaults={
                    "organization": org,
                    "commenter_username": username,
                    "comment_text": comment_text,
                    "status": "received",
                },
            )
            if not created:
                continue
            rules = AutomationRule.objects.filter(organization=org, is_active=True, trigger_type="comment")
            matched_rule = next((r for r in rules if match_rule(r, comment_text)), None)
            if not matched_rule:
                continue
            reply_text = matched_rule.static_response
            if not reply_text and matched_rule.use_ai and settings.GEMINI_API_KEY:
                try:
                    reply_text = generate_reply(ai_cfg, comment_text, snippets)["reply"]
                except Exception:
                    reply_text = ""
            if not reply_text or ai_cfg.automation_mode != "auto" or not ai_cfg.auto_mode_confirmed_at or not token:
                reply_obj.reply_text = reply_text
                reply_obj.status = "pending_review"
                reply_obj.save(update_fields=["reply_text", "status"])
                continue
            if matched_rule.reply_channel in ("comment_public", "comment_both"):
                try:
                    send_public_comment_reply(token, comment_id, reply_text)
                    reply_obj.public_reply_sent = True
                except MetaAPIError as exc:
                    if exc.is_token_invalid:
                        account.status = "expired"
                        account.save(update_fields=["status"])
                except Exception:
                    pass
            if matched_rule.reply_channel in ("comment_private", "comment_both"):
                try:
                    send_private_comment_reply(token, ig_id, comment_id, reply_text)
                    reply_obj.private_reply_sent = True
                except MetaAPIError as exc:
                    if exc.is_token_invalid:
                        account.status = "expired"
                        account.save(update_fields=["status"])
                except Exception:
                    pass
            reply_obj.reply_text = reply_text
            reply_obj.status = "replied"
            reply_obj.save()


class InstagramWebhookView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        mode = request.query_params.get("hub.mode")
        token = request.query_params.get("hub.verify_token")
        challenge = request.query_params.get("hub.challenge", "")
        if mode == "subscribe" and token and token == settings.INSTAGRAM_WEBHOOK_VERIFY_TOKEN:
            return HttpResponse(challenge, content_type="text/plain", status=200)
        return Response({"detail": "Webhook verification failed."}, status=status.HTTP_403_FORBIDDEN)

    def post(self, request):
        sig = request.headers.get("X-Hub-Signature-256", "")
        app_secret = getattr(settings, "META_APP_SECRET", "") or settings.INSTAGRAM_APP_SECRET
        if not verify_meta_signature(request.body, sig, app_secret):
            return Response({"detail": "Invalid webhook signature."}, status=status.HTTP_403_FORBIDDEN)
        try:
            payload = json.loads(request.body.decode("utf-8"))
        except Exception:
            return Response({"detail": "Invalid JSON payload."}, status=status.HTTP_400_BAD_REQUEST)
        event_id = hashlib.sha256(request.body).hexdigest()
        try:
            event, created = WebhookEvent.objects.get_or_create(
                event_id=event_id,
                defaults={"payload": payload, "processed": False},
            )
        except IntegrityError:
            created = False
            event = None
        if created and event is not None:
            try:
                _process_instagram_event(payload)
                event.processed = True
                event.save(update_fields=["processed"])
            except Exception:
                pass
        return Response({"received": True}, status=status.HTTP_200_OK)
