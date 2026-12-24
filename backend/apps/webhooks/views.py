from datetime import datetime, timezone as dt_timezone
import hashlib
import json
import logging
from django.conf import settings
from django.db import DatabaseError, IntegrityError, transaction
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.ai.models import AISettings
from apps.ai.services import generate_reply, is_ai_configured
from apps.automation.models import AutomationRule, CommentReply
from apps.automation.views import match_rule
from apps.common.crypto import EncryptionConfigurationError, decrypt_secret, verify_meta_signature
from apps.conversations.models import Conversation, Message
from apps.instagram.models import InstagramAccount
from apps.instagram.services import (
    MetaAPIError,
    _clean_text,
    _ensure_aware,
    _normalize_external_id,
    send_dm_message,
    send_private_comment_reply,
    send_public_comment_reply,
)
from apps.knowledge.models import KnowledgeSource
from .models import WebhookEvent

logger = logging.getLogger("apps.webhooks")


def _resolve_account_for_entry(entry: dict) -> InstagramAccount | None:
    candidate_ids: list[str] = []
    entry_id = _clean_text(entry.get("id"))
    if entry_id:
        candidate_ids.append(entry_id)
    raw_messaging = entry.get("messaging")
    if isinstance(raw_messaging, list):
        for evt in raw_messaging:
            if not isinstance(evt, dict):
                continue
            rec = evt.get("recipient")
            rec_id = _clean_text(rec.get("id")) if isinstance(rec, dict) else ""
            if rec_id and rec_id not in candidate_ids:
                candidate_ids.append(rec_id)
    raw_changes = entry.get("changes")
    if isinstance(raw_changes, list):
        for change in raw_changes:
            if not isinstance(change, dict) or change.get("field") != "messages":
                continue
            val = change.get("value") if isinstance(change.get("value"), dict) else {}
            rec = val.get("recipient") if isinstance(val.get("recipient"), dict) else {}
            rec_id = _clean_text(rec.get("id"))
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


def _parse_event_timestamp(raw_ts) -> datetime:
    if raw_ts in (None, ""):
        return timezone.now()
    try:
        numeric = float(raw_ts)
        # Meta webhook timestamps are typically Unix milliseconds.
        if numeric > 1e12:
            numeric /= 1000.0
        return datetime.fromtimestamp(numeric, tz=dt_timezone.utc)
    except (TypeError, ValueError, OSError, OverflowError):
        return timezone.now()


def _get_or_create_conversation(org, account: InstagramAccount, ig_id: str, sender_id: str) -> tuple[Conversation, bool]:
    thread_max_len = Conversation._meta.get_field("external_thread_id").max_length or 160
    cust_max_len = Conversation._meta.get_field("customer_ig_id").max_length or 128
    user_max_len = Conversation._meta.get_field("customer_username").max_length or 128
    clean_sender = _clean_text(sender_id, cust_max_len)
    thread_id = _normalize_external_id(f"{ig_id}:{clean_sender}", thread_max_len)

    with transaction.atomic():
        conv = (
            Conversation.objects.filter(organization=org, external_thread_id=thread_id)
            .order_by("-last_message_at", "-created_at")
            .first()
        )
        if conv is None:
            conv = Conversation.objects.create(
                organization=org,
                external_thread_id=thread_id,
                instagram_account=account,
                customer_ig_id=clean_sender,
                customer_username=clean_sender[:user_max_len],
            )
            return conv, True
        if conv.instagram_account_id != account.id:
            conv.instagram_account = account
            conv.save(update_fields=["instagram_account"])
        return conv, False


def _process_single_dm_event(
    evt: dict,
    account: InstagramAccount,
    ai_cfg: AISettings,
    token: str | None,
    token_error: str | None,
    snippets: list[str],
    dm_rules: list[AutomationRule],
) -> None:
    ig_id = _clean_text(account.ig_user_id)
    org = account.organization

    # Skip read/delivery/reaction receipts and non-message events
    if evt.get("read") or evt.get("delivery") or evt.get("reaction"):
        return

    msg_data = evt.get("message") if isinstance(evt.get("message"), dict) else {}
    postback_data = evt.get("postback") if isinstance(evt.get("postback"), dict) else {}

    # Strictly skip echoes, deleted, or unsupported messages
    if msg_data.get("is_echo") or msg_data.get("is_deleted") or msg_data.get("is_unsupported"):
        return

    sender_obj = evt.get("sender") if isinstance(evt.get("sender"), dict) else {}
    recipient_obj = evt.get("recipient") if isinstance(evt.get("recipient"), dict) else {}
    sender_id = _clean_text(sender_obj.get("id"))
    recipient_id = _clean_text(recipient_obj.get("id"))

    # Never reply to messages sent by our own account or addressed to a different account
    if not sender_id or sender_id == ig_id:
        return
    if recipient_id and recipient_id != ig_id:
        return

    text = _clean_text(msg_data.get("text") or postback_data.get("title") or postback_data.get("payload"))
    if not text:
        return

    raw_mid = _clean_text(msg_data.get("mid") or postback_data.get("mid"))
    msg_id_max_len = Message._meta.get_field("external_message_id").max_length or 160
    mid = _normalize_external_id(raw_mid, msg_id_max_len)
    incoming_ts = _parse_event_timestamp(evt.get("timestamp"))

    conv, _conv_created = _get_or_create_conversation(org, account, ig_id, sender_id)

    # Deduplicate incoming messages across webhook retries and envelope variations
    if mid and Message.objects.filter(conversation=conv, external_message_id=mid).exists():
        logger.info("webhook.dm_duplicate account_id=%s conv_id=%s", account.id, conv.id)
        return
    if raw_mid and raw_mid != mid and Message.objects.filter(
        conversation=conv, external_message_id=raw_mid[:msg_id_max_len]
    ).exists():
        logger.info("webhook.dm_duplicate account_id=%s conv_id=%s", account.id, conv.id)
        return

    incoming_msg = Message.objects.create(
        conversation=conv,
        external_message_id=mid,
        sender_type="customer",
        direction="incoming",
        body=text,
        delivery_status="received",
    )
    Message.objects.filter(id=incoming_msg.id).update(sent_at=incoming_ts)
    incoming_msg.sent_at = incoming_ts

    existing_last = _ensure_aware(conv.last_message_at) if conv.last_message_at else None
    if not existing_last or incoming_ts >= existing_last:
        conv.last_message_preview = text[:200]
        conv.last_message_at = incoming_ts
    conv.unread_count = (conv.unread_count or 0) + 1
    conv.save(update_fields=["last_message_preview", "last_message_at", "unread_count"])

    logger.info("webhook.dm_saved account_id=%s conv_id=%s", account.id, conv.id)

    from apps.automation.services import process_incoming_dm_automation

    process_incoming_dm_automation(
        account=account,
        conv=conv,
        incoming_msg=incoming_msg,
        sender_id=sender_id,
        ai_cfg=ai_cfg,
        token=token,
        token_error=token_error,
        snippets=snippets,
        dm_rules=dm_rules,
        source="webhook",
        generate_reply_fn=generate_reply,
        send_dm_fn=send_dm_message,
    )


def _process_instagram_event(payload: dict) -> int:
    entries = payload.get("entry")
    if not isinstance(entries, list):
        return 0
    if payload.get("object") not in (None, "instagram"):
        return 0

    errors = 0
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        account = _resolve_account_for_entry(entry)
        if not account:
            logger.info("webhook.account_not_found")
            continue

        ig_id = _clean_text(account.ig_user_id)
        org = account.organization
        ai_cfg, _ = AISettings.objects.get_or_create(organization=org)

        token = ""
        token_error: str | None = None
        try:
            token = decrypt_secret(account.encrypted_access_token)
            if not token:
                token_error = "Stored Instagram access token could not be decrypted."
        except EncryptionConfigurationError as exc:
            token_error = str(exc)

        snippets = list(
            KnowledgeSource.objects.filter(organization=org, is_active=True).values_list("content", flat=True)[:8]
        )
        dm_rules = list(
            AutomationRule.objects.filter(
                organization=org,
                is_active=True,
                trigger_type__in=("keyword", "dm_incoming", "welcome"),
            ).order_by("priority", "-created_at")
        )

        # Incoming DMs & postbacks
        raw_messaging = entry.get("messaging")
        if isinstance(raw_messaging, list):
            for evt in raw_messaging:
                if not isinstance(evt, dict):
                    continue
                try:
                    _process_single_dm_event(evt, account, ai_cfg, token, token_error, snippets, dm_rules)
                except (DatabaseError, Exception) as exc:
                    errors += 1
                    logger.exception(
                        "webhook.dm_event_error account_id=%s exc=%s",
                        account.id,
                        type(exc).__name__,
                    )

        # Incoming Comments & v22+ changes[field=messages] payloads
        raw_changes = entry.get("changes")
        if isinstance(raw_changes, list):
            for change in raw_changes:
                if not isinstance(change, dict):
                    continue
                if change.get("field") == "messages":
                    val = change.get("value") if isinstance(change.get("value"), dict) else {}
                    if val:
                        try:
                            _process_single_dm_event(val, account, ai_cfg, token, token_error, snippets, dm_rules)
                        except (DatabaseError, Exception) as exc:
                            errors += 1
                            logger.exception(
                                "webhook.dm_change_event_error account_id=%s exc=%s",
                                account.id,
                                type(exc).__name__,
                            )
                    continue
                if change.get("field") != "comments":
                    continue
                try:
                    val = change.get("value") if isinstance(change.get("value"), dict) else {}
                    raw_comment_id = _clean_text(val.get("id"))
                    comment_max = CommentReply._meta.get_field("external_comment_id").max_length or 160
                    comment_id = _normalize_external_id(raw_comment_id, comment_max)
                    comment_text = _clean_text(val.get("text"))
                    from_obj = val.get("from") if isinstance(val.get("from"), dict) else {}
                    username = _clean_text(from_obj.get("username"), 128)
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
                    rules = AutomationRule.objects.filter(
                        organization=org, is_active=True, trigger_type="comment"
                    ).order_by("priority", "-created_at")
                    matched_rule = next((r for r in rules if match_rule(r, comment_text)), None)
                    if not matched_rule:
                        continue
                    reply_text = _clean_text(matched_rule.static_response)
                    if not reply_text and matched_rule.use_ai and is_ai_configured():
                        try:
                            reply_text = _clean_text(generate_reply(ai_cfg, comment_text, snippets)["reply"])
                        except Exception as exc:
                            logger.exception("webhook.comment_ai_failed account_id=%s exc=%s", account.id, type(exc).__name__)
                            reply_text = ""
                    if not reply_text or ai_cfg.automation_mode != "auto" or not ai_cfg.auto_mode_confirmed_at or not token:
                        reply_obj.reply_text = reply_text
                        reply_obj.status = "pending_review"
                        reply_obj.save(update_fields=["reply_text", "status"])
                        continue
                    if matched_rule.reply_channel in ("comment_public", "comment_both"):
                        try:
                            send_public_comment_reply(token, raw_comment_id, reply_text)
                            reply_obj.public_reply_sent = True
                        except MetaAPIError as exc:
                            if exc.is_token_invalid:
                                account.status = "expired"
                                account.save(update_fields=["status"])
                            logger.warning("webhook.comment_public_failed account_id=%s code=%s", account.id, exc.error_code)
                        except Exception as exc:
                            logger.exception("webhook.comment_public_error account_id=%s exc=%s", account.id, type(exc).__name__)
                    if matched_rule.reply_channel in ("comment_private", "comment_both"):
                        try:
                            send_private_comment_reply(token, ig_id, raw_comment_id, reply_text)
                            reply_obj.private_reply_sent = True
                        except MetaAPIError as exc:
                            if exc.is_token_invalid:
                                account.status = "expired"
                                account.save(update_fields=["status"])
                            logger.warning("webhook.comment_private_failed account_id=%s code=%s", account.id, exc.error_code)
                        except Exception as exc:
                            logger.exception("webhook.comment_private_error account_id=%s exc=%s", account.id, type(exc).__name__)
                    reply_obj.reply_text = reply_text
                    reply_obj.status = "replied"
                    reply_obj.save()
                except Exception as exc:
                    errors += 1
                    logger.exception("webhook.comment_event_error account_id=%s exc=%s", account.id, type(exc).__name__)

    return errors


class InstagramWebhookView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        mode = request.query_params.get("hub.mode")
        token = request.query_params.get("hub.verify_token")
        challenge = request.query_params.get("hub.challenge", "")
        if mode == "subscribe" and token and token == settings.INSTAGRAM_WEBHOOK_VERIFY_TOKEN:
            logger.info("webhook.verify_ok")
            return HttpResponse(challenge, content_type="text/plain", status=200)
        logger.warning("webhook.verify_failed")
        return Response({"detail": "Webhook verification failed."}, status=status.HTTP_403_FORBIDDEN)

    def post(self, request):
        sig = request.headers.get("X-Hub-Signature-256", "")
        app_secret = getattr(settings, "META_APP_SECRET", "") or settings.INSTAGRAM_APP_SECRET
        if not app_secret:
            logger.error("webhook.missing_app_secret")
            return Response({"detail": "Webhook secret is not configured."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        if not verify_meta_signature(request.body, sig, app_secret):
            logger.warning("webhook.signature_invalid")
            return Response({"detail": "Invalid webhook signature."}, status=status.HTTP_403_FORBIDDEN)
        try:
            payload = json.loads(request.body.decode("utf-8"))
        except Exception:
            logger.warning("webhook.invalid_json")
            return Response({"detail": "Invalid JSON payload."}, status=status.HTTP_400_BAD_REQUEST)
        if not isinstance(payload, dict):
            return Response({"detail": "Invalid webhook payload."}, status=status.HTTP_400_BAD_REQUEST)

        event_id = hashlib.sha256(request.body).hexdigest()
        event = None
        should_process = False
        try:
            event, created = WebhookEvent.objects.get_or_create(
                event_id=event_id,
                defaults={"payload": payload, "processed": False},
            )
            should_process = created or not event.processed
        except IntegrityError:
            event = WebhookEvent.objects.filter(event_id=event_id).first()
            should_process = bool(event and not event.processed)

        if should_process and event is not None:
            try:
                error_count = _process_instagram_event(payload)
                if error_count == 0:
                    event.processed = True
                    event.save(update_fields=["processed"])
                else:
                    logger.warning("webhook.event_partial_failure event_id_prefix=%s errors=%d", event_id[:12], error_count)
            except Exception as exc:
                logger.exception("webhook.event_processing_failed event_id_prefix=%s exc=%s", event_id[:12], type(exc).__name__)
        else:
            logger.info("webhook.event_duplicate event_id_prefix=%s", event_id[:12])

        return Response({"received": True}, status=status.HTTP_200_OK)
