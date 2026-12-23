from datetime import timedelta
import logging
from django.utils import timezone
from apps.ai.models import AISettings, AIUsageLog
from apps.ai.services import generate_reply as default_generate_reply, is_ai_configured
from apps.automation.models import AutomationLog, AutomationRule
from apps.conversations.models import Conversation, Message
from apps.instagram.models import InstagramAccount
from apps.knowledge.models import KnowledgeSource
from apps.notifications.services import create_notification

logger = logging.getLogger("apps.automation")
META_MESSAGING_WINDOW = timedelta(hours=24)


def _match_rule(rule: AutomationRule, text: str) -> bool:
    cleaned = (text or "").strip().lower()
    keywords = [k.strip().lower() for k in (rule.keyword or "").split(",") if k.strip()]
    if not keywords:
        return True
    if rule.match_mode == "exact":
        return any(cleaned == k for k in keywords)
    if rule.match_mode == "starts_with":
        return any(cleaned.startswith(k) for k in keywords)
    return any(k in cleaned for k in keywords)


def _safe_automation_log(org, rule, action: str, detail: str, status_value: str) -> None:
    from apps.instagram.services import _clean_text, _sanitize_log_text

    try:
        AutomationLog.objects.create(
            organization=org,
            rule=rule,
            action=_clean_text(action, 100),
            detail=_sanitize_log_text(detail, 400),
            status=_clean_text(status_value, 24),
        )
    except Exception:
        logger.exception("automation_failed stage=automation_log action=%s", action)


def _safe_notify(org, title: str, message: str, *, category: str = "system", action_url: str = "/app/inbox") -> None:
    from apps.instagram.services import _clean_text, _sanitize_log_text

    try:
        create_notification(
            org,
            _clean_text(title, 160),
            _sanitize_log_text(message, 300),
            category=category,
            action_url=action_url,
        )
    except Exception:
        logger.exception("automation_failed stage=notification category=%s", category)


def _save_draft_suggestion(
    org,
    conv: Conversation,
    matched_rule: AutomationRule | None,
    reply_text: str,
    sender_label: str,
    reason: str,
    action: str = "dm_suggested",
) -> None:
    Message.objects.create(
        conversation=conv,
        sender_type="ai",
        direction="outgoing",
        body=reply_text,
        ai_suggestion_status="pending",
        delivery_status="draft",
    )
    _safe_automation_log(org, matched_rule, action, reason, "succeeded")
    _safe_notify(
        org,
        "AI reply ready for review",
        f"Drafted reply for {sender_label}.",
        category="conversation",
        action_url="/app/inbox",
    )


def process_incoming_dm_automation(
    *,
    account: InstagramAccount,
    conv: Conversation,
    incoming_msg: Message,
    sender_id: str,
    ai_cfg: AISettings | None = None,
    token: str | None = None,
    token_error: str | None = None,
    snippets: list[str] | None = None,
    dm_rules: list[AutomationRule] | None = None,
    source: str = "webhook",
    generate_reply_fn=None,
    send_dm_fn=None,
) -> dict:
    """
    Execute the complete automatic reply pipeline for a single incoming DM.
    Called identically for both Meta webhook arrivals and newly synced incoming DMs.

    Emits structured stage logs WITHOUT logging tokens, API keys, secrets, or message text:
      incoming_message_received -> automation_trigger_started ->
      (automation_skipped | ai_generation_started -> ai_generation_succeeded ->
       instagram_reply_sending -> instagram_reply_sent | automation_failed)
    """
    from apps.common.crypto import EncryptionConfigurationError, decrypt_secret
    from apps.instagram.services import (
        MetaAPIError,
        _clean_text,
        _ensure_aware,
        _normalize_external_id,
        _sanitize_log_text,
        send_dm_message as default_send_dm_message,
    )

    gen_fn = generate_reply_fn or default_generate_reply
    send_fn = send_dm_fn or default_send_dm_message
    org = account.organization
    ig_id = _clean_text(account.ig_user_id)
    text = _clean_text(incoming_msg.body)
    incoming_ts = _ensure_aware(incoming_msg.sent_at) if incoming_msg.sent_at else timezone.now()

    logger.info(
        "incoming_message_received source=%s account_id=%s conv_id=%s msg_id=%s",
        source,
        account.id,
        conv.id,
        incoming_msg.id,
    )

    # Hard guard: never trigger automation for outgoing or non-customer messages
    if incoming_msg.direction != "incoming" or incoming_msg.sender_type != "customer":
        logger.info("automation_skipped reason=not_incoming_customer source=%s msg_id=%s", source, incoming_msg.id)
        return {"status": "skipped", "reason": "not_incoming_customer"}

    if not text or not sender_id or sender_id == ig_id:
        logger.info("automation_skipped reason=invalid_sender_or_empty source=%s msg_id=%s", source, incoming_msg.id)
        return {"status": "skipped", "reason": "invalid_sender_or_empty"}

    if account.status != "connected":
        logger.info("automation_skipped reason=account_not_connected account_id=%s", account.id)
        return {"status": "skipped", "reason": "account_not_connected"}

    logger.info(
        "automation_trigger_started source=%s account_id=%s conv_id=%s msg_id=%s",
        source,
        account.id,
        conv.id,
        incoming_msg.id,
    )

    if ai_cfg is None:
        ai_cfg, _ = AISettings.objects.get_or_create(organization=org)

    # Prevent duplicate replies to messages that already received an outgoing reply or newer AI draft
    if conv.messages.filter(direction="outgoing", delivery_status="delivered", sent_at__gt=incoming_ts).exists():
        logger.info("automation_skipped reason=already_replied source=%s conv_id=%s msg_id=%s", source, conv.id, incoming_msg.id)
        return {"status": "skipped", "reason": "already_replied"}

    if conv.messages.filter(sender_type="ai", ai_suggestion_status="pending", sent_at__gte=incoming_ts).exists():
        logger.info("automation_skipped reason=draft_already_exists source=%s conv_id=%s msg_id=%s", source, conv.id, incoming_msg.id)
        return {"status": "skipped", "reason": "draft_already_exists"}

    if conv.ai_takeover_paused:
        logger.info("automation_skipped reason=human_takeover source=%s conv_id=%s", source, conv.id)
        return {"status": "skipped", "reason": "human_takeover"}

    if ai_cfg.automation_mode == "off":
        logger.info("automation_skipped reason=mode_off source=%s org_id=%s", source, org.id)
        return {"status": "skipped", "reason": "mode_off"}

    # For DM sync, never auto-reply to stale messages outside Meta's 24-hour window
    within_window = (timezone.now() - incoming_ts) <= META_MESSAGING_WINDOW
    if source == "dm_sync" and not within_window:
        logger.info("automation_skipped reason=outside_24h_window source=%s conv_id=%s", source, conv.id)
        return {"status": "skipped", "reason": "outside_24h_window"}

    if dm_rules is None:
        dm_rules = list(
            AutomationRule.objects.filter(
                organization=org,
                is_active=True,
                trigger_type__in=("keyword", "dm_incoming", "welcome"),
            ).order_by("priority", "-created_at")
        )

    matched_rule = next((r for r in dm_rules if r.trigger_type != "keyword" or _match_rule(r, text)), None)
    reply_text = ""
    reply_source = ""

    if matched_rule:
        if matched_rule.static_response:
            reply_text = _clean_text(matched_rule.static_response)
            reply_source = "static_rule"
        elif not matched_rule.use_ai:
            logger.info("automation_skipped reason=rule_ai_disabled source=%s rule_id=%s", source, matched_rule.id)
            return {"status": "skipped", "reason": "rule_ai_disabled"}

    if not reply_text:
        if not is_ai_configured():
            logger.warning("automation_skipped reason=missing_gemini_key source=%s org_id=%s", source, org.id)
            _safe_automation_log(
                org,
                matched_rule,
                "ai_reply_skipped",
                "GEMINI_API_KEY is not configured on the backend.",
                "failed",
            )
            _safe_notify(
                org,
                "AI auto-reply unavailable",
                "GEMINI_API_KEY is not configured on the backend server.",
                category="system",
                action_url="/app/ai",
            )
            return {"status": "skipped", "reason": "missing_gemini_key"}

        if snippets is None:
            snippets = list(
                KnowledgeSource.objects.filter(organization=org, is_active=True).values_list("content", flat=True)[:8]
            )

        history_msgs = list(conv.messages.exclude(id=incoming_msg.id).order_by("-sent_at")[:8])
        history_msgs.reverse()
        history = [f"{m.sender_type}: {m.body}" for m in history_msgs if m.body]

        logger.info(
            "ai_generation_started source=%s account_id=%s conv_id=%s model=%s context_count=%d history_count=%d",
            source,
            account.id,
            conv.id,
            ai_cfg.model,
            len(snippets),
            len(history),
        )
        try:
            ai_res = gen_fn(ai_cfg, text, snippets, history)
            reply_text = _clean_text(ai_res.get("reply"))
            reply_source = "gemini_ai"
            AIUsageLog.objects.create(
                organization=org,
                model=ai_res["model"],
                operation="webhook_dm" if source == "webhook" else "sync_dm",
                input_tokens=ai_res["input_tokens"],
                output_tokens=ai_res["output_tokens"],
                latency_ms=ai_res["latency_ms"],
                status="success",
            )
            logger.info(
                "ai_generation_succeeded source=%s account_id=%s conv_id=%s model=%s latency_ms=%d",
                source,
                account.id,
                conv.id,
                ai_res["model"],
                ai_res["latency_ms"],
            )
        except Exception as exc:
            logger.exception(
                "automation_failed stage=ai_generation source=%s account_id=%s conv_id=%s exc=%s",
                source,
                account.id,
                conv.id,
                type(exc).__name__,
            )
            try:
                AIUsageLog.objects.create(
                    organization=org,
                    model=ai_cfg.model,
                    operation="webhook_dm" if source == "webhook" else "sync_dm",
                    status="error",
                )
            except Exception:
                pass
            _safe_automation_log(
                org,
                matched_rule,
                "ai_reply_failed",
                f"Gemini reply generation failed ({type(exc).__name__}): {_sanitize_log_text(str(exc))}",
                "failed",
            )
            _safe_notify(
                org,
                "AI reply generation failed",
                f"Gemini failed to generate a reply ({type(exc).__name__}). Check backend logs.",
                category="system",
                action_url="/app/ai",
            )
            return {"status": "failed", "reason": "ai_generation_failed"}

    if not reply_text:
        logger.info("automation_skipped reason=empty_reply source=%s conv_id=%s", source, conv.id)
        return {"status": "skipped", "reason": "empty_reply"}

    sender_label = conv.customer_username or sender_id
    auto_enabled = ai_cfg.automation_mode == "auto" and bool(ai_cfg.auto_mode_confirmed_at)

    if not auto_enabled:
        skip_reason = "suggest_mode" if ai_cfg.automation_mode == "suggest" else "unconfirmed_auto_mode"
        detail = (
            "Draft saved for manual approval (Suggest Mode)"
            if ai_cfg.automation_mode == "suggest"
            else "Draft saved — confirm Auto Mode in AI Settings to send automatically"
        )
        _save_draft_suggestion(org, conv, matched_rule, reply_text, sender_label, detail)
        logger.info("automation_skipped reason=%s source=%s conv_id=%s", skip_reason, source, conv.id)
        return {"status": "draft_saved", "reason": skip_reason}

    if not within_window:
        _save_draft_suggestion(
            org,
            conv,
            matched_rule,
            reply_text,
            sender_label,
            "Skipped automatic send: outside Meta 24-hour messaging window. Draft saved for manual review.",
            action="auto_dm_skipped_window",
        )
        logger.info("automation_skipped reason=outside_24h_window source=%s conv_id=%s", source, conv.id)
        return {"status": "draft_saved", "reason": "outside_24h_window"}

    resolved_token = token
    resolved_token_err = token_error
    if resolved_token is None:
        try:
            resolved_token = decrypt_secret(account.encrypted_access_token)
            if not resolved_token:
                resolved_token_err = "Stored Instagram access token could not be decrypted."
        except EncryptionConfigurationError as exc:
            resolved_token = ""
            resolved_token_err = str(exc)

    if not resolved_token:
        reason = resolved_token_err or "Stored Instagram access token could not be decrypted. Reconnect Instagram."
        logger.warning("automation_failed stage=token_decrypt source=%s account_id=%s conv_id=%s", source, account.id, conv.id)
        _safe_automation_log(org, matched_rule, "auto_dm_failed", reason, "failed")
        _safe_notify(
            org,
            "Automatic DM reply failed",
            "Instagram access token could not be decrypted. Check FIELD_ENCRYPTION_KEY or reconnect Instagram.",
            category="system",
            action_url="/app/instagram",
        )
        return {"status": "failed", "reason": "token_unavailable"}

    msg_id_max_len = Message._meta.get_field("external_message_id").max_length or 160
    logger.info(
        "instagram_reply_sending source=%s account_id=%s conv_id=%s reply_source=%s",
        source,
        account.id,
        conv.id,
        reply_source,
    )
    try:
        send_res = send_fn(resolved_token, ig_id, sender_id, reply_text, max_retries=1)
        out_mid = _normalize_external_id(_clean_text(send_res.get("message_id")), msg_id_max_len)
        sent_at = timezone.now()
        out_msg = Message.objects.create(
            conversation=conv,
            external_message_id=out_mid,
            sender_type="ai",
            direction="outgoing",
            body=reply_text,
            delivery_status="delivered",
        )
        Message.objects.filter(id=out_msg.id).update(sent_at=sent_at)
        conv.last_message_preview = reply_text[:200]
        conv.last_message_at = sent_at
        conv.save(update_fields=["last_message_preview", "last_message_at"])
        if matched_rule:
            matched_rule.execution_count = (matched_rule.execution_count or 0) + 1
            matched_rule.save(update_fields=["execution_count"])
        _safe_automation_log(
            org,
            matched_rule,
            "auto_dm_sent",
            f"Automatic reply sent via Meta Messaging API ({reply_source}, {source}).",
            "succeeded",
        )
        logger.info(
            "instagram_reply_sent source=%s account_id=%s conv_id=%s out_msg_id=%s reply_source=%s",
            source,
            account.id,
            conv.id,
            out_msg.id,
            reply_source,
        )
        return {"status": "sent", "reply_source": reply_source, "message_id": str(out_msg.id)}
    except MetaAPIError as exc:
        if exc.is_token_invalid:
            account.status = "expired"
            account.save(update_fields=["status"])
        safe_detail = _sanitize_log_text(f"{exc.formatted_detail()} {exc.hint()}", 400)
        logger.warning(
            "automation_failed stage=instagram_send source=%s account_id=%s conv_id=%s status=%s code=%s subcode=%s classification=%s",
            source,
            account.id,
            conv.id,
            exc.status_code,
            exc.error_code,
            exc.error_subcode,
            exc.classification,
        )
        _safe_automation_log(org, matched_rule, "auto_dm_failed", safe_detail, "failed")
        _safe_notify(
            org,
            "Automatic DM reply failed",
            f"Meta Graph API rejected reply ({exc.formatted_detail()}).",
            category="system",
            action_url="/app/instagram",
        )
        return {"status": "failed", "reason": exc.classification}
    except Exception as exc:
        logger.exception(
            "automation_failed stage=instagram_send_unexpected source=%s account_id=%s conv_id=%s exc=%s",
            source,
            account.id,
            conv.id,
            type(exc).__name__,
        )
        _safe_automation_log(
            org,
            matched_rule,
            "auto_dm_failed",
            f"Unexpected send error ({type(exc).__name__}).",
            "failed",
        )
        _safe_notify(
            org,
            "Automatic DM reply failed",
            f"Unexpected error sending Instagram reply ({type(exc).__name__}).",
            category="system",
            action_url="/app/instagram",
        )
        return {"status": "failed", "reason": "unexpected_send_error"}
