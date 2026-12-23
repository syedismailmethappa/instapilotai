from datetime import datetime
import logging
from urllib.parse import urlencode
import httpx
from django.conf import settings
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from apps.common.crypto import decrypt_secret
from apps.conversations.models import Conversation, Message

logger = logging.getLogger("apps.instagram")


class MetaAPIError(Exception):
    def __init__(
        self,
        message: str,
        *,
        status_code: int = 502,
        error_code: int | None = None,
        error_subcode: int | None = None,
    ):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.error_subcode = error_subcode

    @property
    def is_token_invalid(self) -> bool:
        return self.status_code == 401 or self.error_code in (102, 190, 463, 467)

    @property
    def is_permission_error(self) -> bool:
        return self.status_code == 403 or self.error_code in (10, 200, 230, 294)


def _graph_base() -> str:
    version = (settings.INSTAGRAM_GRAPH_API_VERSION or "v22.0").strip().lstrip("/")
    return f"https://graph.facebook.com/{version}"


def _parse_meta_error(resp: httpx.Response, fallback: str) -> MetaAPIError:
    err_code = None
    err_subcode = None
    message = fallback
    try:
        payload = resp.json()
        err = payload.get("error") or {}
        if isinstance(err, dict):
            err_code = err.get("code")
            err_subcode = err.get("error_subcode")
            msg = err.get("error_user_msg") or err.get("message")
            if msg:
                message = str(msg)
        elif payload.get("error_description"):
            message = str(payload["error_description"])
    except Exception:
        pass
    return MetaAPIError(
        message,
        status_code=resp.status_code,
        error_code=err_code,
        error_subcode=err_subcode,
    )


def _safe_int(value, default: int = 0) -> int:
    try:
        return max(int(value), 0)
    except (TypeError, ValueError):
        return default


def _request_json(method: str, url: str, *, access_token: str | None = None, params: dict | None = None, json: dict | None = None, fallback_error: str = "Meta Graph API request failed.") -> dict:
    headers = {}
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    try:
        resp = httpx.request(method, url, headers=headers, params=params, json=json, timeout=15.0)
    except httpx.HTTPError as exc:
        logger.warning("meta_api.network_error method=%s exc=%s", method, type(exc).__name__)
        raise MetaAPIError(f"Network error contacting Meta Graph API: {type(exc).__name__}") from exc
    if resp.status_code >= 400:
        err = _parse_meta_error(resp, fallback_error)
        logger.warning(
            "meta_api.error method=%s status=%s code=%s subcode=%s",
            method,
            err.status_code,
            err.error_code,
            err.error_subcode,
        )
        raise err
    try:
        payload = resp.json()
    except Exception as exc:
        logger.warning("meta_api.invalid_json method=%s status=%s", method, resp.status_code)
        raise MetaAPIError("Invalid JSON response from Meta Graph API.") from exc
    if not isinstance(payload, dict):
        raise MetaAPIError("Unexpected response format from Meta Graph API.")
    return payload


def is_meta_configured() -> bool:
    return bool(
        settings.META_APP_ID
        and settings.META_APP_SECRET
        and settings.META_LOGIN_CONFIG_ID
        and settings.INSTAGRAM_REDIRECT_URI
    )


def build_oauth_url(state: str) -> str:
    params = {
        "client_id": settings.META_APP_ID,
        "config_id": settings.META_LOGIN_CONFIG_ID,
        "redirect_uri": settings.INSTAGRAM_REDIRECT_URI,
        "response_type": "code",
        "state": state,
    }
    return f"https://www.facebook.com/dialog/oauth?{urlencode(params)}"


def exchange_code_for_token(code: str) -> dict:
    data = _request_json(
        "GET",
        f"{_graph_base()}/oauth/access_token",
        params={
            "client_id": settings.META_APP_ID,
            "client_secret": settings.META_APP_SECRET,
            "redirect_uri": settings.INSTAGRAM_REDIRECT_URI,
            "code": code,
        },
        fallback_error="Failed to exchange Meta authorization code.",
    )
    access_token = data.get("access_token")
    if not isinstance(access_token, str) or not access_token.strip():
        raise MetaAPIError("Meta did not return a System User access token.")
    logger.info(
        "meta_oauth.token_exchange_ok version=%s has_expires_in=%s",
        settings.INSTAGRAM_GRAPH_API_VERSION,
        bool(data.get("expires_in")),
    )
    return data


def fetch_client_business_id(access_token: str) -> str:
    data = _request_json(
        "GET",
        f"{_graph_base()}/me",
        access_token=access_token,
        params={"fields": "id,client_business_id"},
        fallback_error="Failed to retrieve client business ID from Meta.",
    )
    biz_id = str(data.get("client_business_id") or "").strip()
    logger.info("meta_oauth.client_business_id_ok present=%s", bool(biz_id))
    return biz_id


def fetch_instagram_profile(access_token: str, ig_user_id: str) -> dict:
    return _request_json(
        "GET",
        f"{_graph_base()}/{ig_user_id}",
        access_token=access_token,
        params={"fields": "id,username,name,profile_picture_url,followers_count"},
        fallback_error="Failed to fetch Instagram professional account profile.",
    )


def fetch_assigned_instagram_accounts(access_token: str) -> list[dict]:
    accounts: list[dict] = []
    next_url: str | None = f"{_graph_base()}/me/assigned_instagram_accounts"
    next_params: dict | None = {"fields": "id,username"}
    pages = 0
    while next_url and pages < 10:
        payload = _request_json(
            "GET",
            next_url,
            access_token=access_token,
            params=next_params,
            fallback_error="Failed to retrieve assigned Instagram accounts.",
        )
        raw_items = payload.get("data")
        if not isinstance(raw_items, list):
            raw_items = []
        for item in raw_items:
            if not isinstance(item, dict):
                continue
            ig_id = str(item.get("id") or "").strip()
            if not ig_id:
                continue
            profile = dict(item)
            try:
                enriched = fetch_instagram_profile(access_token, ig_id)
                profile.update({k: v for k, v in enriched.items() if v not in (None, "")})
            except MetaAPIError as exc:
                if exc.is_token_invalid:
                    raise
                logger.warning(
                    "meta_oauth.profile_enrich_failed status=%s code=%s",
                    exc.status_code,
                    exc.error_code,
                )
            accounts.append(
                {
                    "ig_user_id": ig_id,
                    "username": str(profile.get("username") or ""),
                    "name": str(profile.get("name") or ""),
                    "profile_picture_url": str(profile.get("profile_picture_url") or ""),
                    "account_type": str(profile.get("account_type") or "BUSINESS"),
                    "followers_count": _safe_int(profile.get("followers_count"), 0),
                }
            )
        paging = payload.get("paging")
        next_url = paging.get("next") if isinstance(paging, dict) else None
        next_params = None
        pages += 1
    logger.info("meta_oauth.assigned_accounts_ok count=%d pages=%d", len(accounts), pages)
    return accounts


def subscribe_instagram_account(
    access_token: str,
    ig_user_id: str,
    subscribed_fields: str = "messages,comments",
) -> bool:
    data = _request_json(
        "POST",
        f"{_graph_base()}/{ig_user_id}/subscribed_apps",
        access_token=access_token,
        params={"subscribed_fields": subscribed_fields},
        fallback_error="Failed to subscribe Instagram account to Meta webhooks.",
    )
    return bool(data.get("success", True))


def send_dm_message(access_token: str, ig_user_id: str, recipient_id: str, text: str) -> dict:
    node = ig_user_id or "me"
    return _request_json(
        "POST",
        f"{_graph_base()}/{node}/messages",
        access_token=access_token,
        json={"recipient": {"id": recipient_id}, "message": {"text": text}},
        fallback_error="Failed to send Instagram DM via Meta Graph API.",
    )


def send_public_comment_reply(access_token: str, comment_id: str, text: str) -> dict:
    return _request_json(
        "POST",
        f"{_graph_base()}/{comment_id}/replies",
        access_token=access_token,
        json={"message": text},
        fallback_error="Failed to post public Instagram comment reply.",
    )


def send_private_comment_reply(access_token: str, ig_user_id: str, comment_id: str, text: str) -> dict:
    node = ig_user_id or "me"
    return _request_json(
        "POST",
        f"{_graph_base()}/{node}/messages",
        access_token=access_token,
        json={"recipient": {"comment_id": comment_id}, "message": {"text": text}},
        fallback_error="Failed to send private reply to Instagram comment.",
    )


def fetch_instagram_conversations(access_token: str, ig_user_id: str, limit: int = 20) -> list[dict]:
    payload = _request_json(
        "GET",
        f"{_graph_base()}/{ig_user_id}/conversations",
        access_token=access_token,
        params={
            "platform": "instagram",
            "limit": limit,
            "fields": "id,updated_time,participants{id,username,name},messages.limit(20){id,message,from,to,created_time}",
        },
        fallback_error="Failed to fetch Instagram DM conversations.",
    )
    conversations = payload.get("data") or []
    results = []
    for conv in conversations:
        conv_copy = dict(conv)
        if not (conv_copy.get("messages") or {}).get("data") and conv_copy.get("id"):
            detail = _request_json(
                "GET",
                f"{_graph_base()}/{conv_copy['id']}",
                access_token=access_token,
                params={"fields": "id,participants{id,username,name},messages.limit(20){id,message,from,to,created_time}"},
                fallback_error="Failed to fetch Instagram conversation messages.",
            )
            conv_copy.update(detail)
        results.append(conv_copy)
    return results


def _parse_meta_time(value: str | None) -> datetime:
    if value:
        parsed = parse_datetime(value)
        if parsed is not None:
            return timezone.make_aware(parsed) if timezone.is_naive(parsed) else parsed
    return timezone.now()


def sync_account_messages(account) -> dict:
    token = decrypt_secret(account.encrypted_access_token)
    if not token:
        raise MetaAPIError("Stored Instagram access token is unavailable. Please reconnect.", status_code=401, error_code=190)

    try:
        threads = fetch_instagram_conversations(token, account.ig_user_id)
    except MetaAPIError as exc:
        if exc.is_token_invalid:
            account.status = "expired"
            account.save(update_fields=["status"])
        raise

    conversations_synced = 0
    messages_created = 0
    for thread in threads:
        participants = (thread.get("participants") or {}).get("data") or []
        customer = next((p for p in participants if str(p.get("id") or "") != account.ig_user_id), None)
        if not customer and participants:
            customer = participants[0]
        customer_id = str((customer or {}).get("id") or "")
        customer_username = str((customer or {}).get("username") or "")
        customer_name = str((customer or {}).get("name") or "")

        raw_messages = list((thread.get("messages") or {}).get("data") or [])
        if not customer_id:
            for m in raw_messages:
                frm = m.get("from") or {}
                if str(frm.get("id") or "") and str(frm.get("id")) != account.ig_user_id:
                    customer_id = str(frm["id"])
                    customer_username = customer_username or str(frm.get("username") or "")
                    customer_name = customer_name or str(frm.get("name") or "")
                    break
        if not customer_id:
            continue

        conv, created = Conversation.objects.get_or_create(
            organization=account.organization,
            external_thread_id=f"{account.ig_user_id}:{customer_id}",
            defaults={
                "instagram_account": account,
                "customer_ig_id": customer_id,
                "customer_username": customer_username or customer_id,
                "customer_name": customer_name,
            },
        )
        if not created:
            update_fields = []
            if conv.instagram_account_id != account.id:
                conv.instagram_account = account
                update_fields.append("instagram_account")
            if customer_username and conv.customer_username != customer_username:
                conv.customer_username = customer_username
                update_fields.append("customer_username")
            if customer_name and conv.customer_name != customer_name:
                conv.customer_name = customer_name
                update_fields.append("customer_name")
            if update_fields:
                conv.save(update_fields=update_fields)

        raw_messages.reverse()
        for m in raw_messages:
            mid = str(m.get("id") or "").strip()
            body = str(m.get("message") or "").strip()
            if not body:
                continue
            if mid and Message.objects.filter(conversation=conv, external_message_id=mid).exists():
                continue
            sender_id = str((m.get("from") or {}).get("id") or "")
            is_outgoing = sender_id == account.ig_user_id
            msg = Message.objects.create(
                conversation=conv,
                external_message_id=mid,
                sender_type="agent" if is_outgoing else "customer",
                direction="outgoing" if is_outgoing else "incoming",
                body=body,
                delivery_status="delivered" if is_outgoing else "received",
            )
            sent_ts = _parse_meta_time(m.get("created_time"))
            Message.objects.filter(id=msg.id).update(sent_at=sent_ts)
            messages_created += 1
            if not conv.last_message_at or sent_ts >= conv.last_message_at:
                conv.last_message_preview = body[:200]
                conv.last_message_at = sent_ts
                conv.save(update_fields=["last_message_preview", "last_message_at"])
        conversations_synced += 1

    account.last_synced_at = timezone.now()
    account.save(update_fields=["last_synced_at"])
    return {"conversations_synced": conversations_synced, "messages_created": messages_created}
