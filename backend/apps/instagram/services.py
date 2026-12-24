from datetime import datetime
import logging
import re
import time
from urllib.parse import urlencode
import httpx
from django.conf import settings
from django.db import DatabaseError, transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from apps.common.crypto import (
    EncryptionConfigurationError,
    TokenDecryptionError,
    decrypt_secret,
    sha256_hex,
)
from apps.conversations.models import Conversation, Message

logger = logging.getLogger("apps.instagram")

UNIFIED_LOGIN_HOST = "https://graph.facebook.com"
REQUIRED_DM_PERMISSIONS = ("instagram_manage_messages", "instagram_basic")

_SECRET_PATTERNS = (
    re.compile(r"(Bearer\s+)[^\s,;\"']+", re.IGNORECASE),
    re.compile(r"((?:access_token|client_secret|code|fb_exchange_token)=)[^&\s\"']+", re.IGNORECASE),
    re.compile(r"\b(?:EAA|IG)[A-Za-z0-9_-]{12,}\b"),
)


def _sanitize_log_text(text: str | None, max_len: int = 240) -> str:
    if not text:
        return ""
    cleaned = str(text).replace("\x00", "").replace("\r", " ").replace("\n", " ").strip()
    for idx, pattern in enumerate(_SECRET_PATTERNS):
        if idx < 2:
            cleaned = pattern.sub(r"\1[REDACTED]", cleaned)
        else:
            cleaned = pattern.sub("[REDACTED_TOKEN]", cleaned)
    return cleaned[:max_len]


def _clean_text(value, max_len: int | None = None) -> str:
    if value is None:
        return ""
    cleaned = str(value).replace("\x00", "").strip()
    return cleaned[:max_len] if max_len is not None else cleaned


def _normalize_external_id(raw_id: str, max_len: int) -> str:
    cleaned = _clean_text(raw_id)
    if not cleaned:
        return ""
    if len(cleaned) <= max_len:
        return cleaned
    digest = sha256_hex(cleaned)[:16]
    keep = max(max_len - 17, 1)
    return f"{cleaned[:keep]}_{digest}"


def _ensure_aware(dt: datetime) -> datetime:
    if timezone.is_naive(dt):
        return timezone.make_aware(dt)
    return dt


class MetaAPIError(Exception):
    def __init__(
        self,
        message: str,
        *,
        status_code: int = 502,
        error_code: int | None = None,
        error_subcode: int | None = None,
        error_type: str | None = None,
        fbtrace_id: str | None = None,
        endpoint: str | None = None,
    ):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.error_subcode = error_subcode
        self.error_type = error_type
        self.fbtrace_id = fbtrace_id
        self.endpoint = endpoint

    @property
    def is_token_invalid(self) -> bool:
        return self.status_code == 401 or self.error_code in (102, 190, 463, 467)

    @property
    def is_permission_error(self) -> bool:
        return self.status_code == 403 or self.error_code in (10, 200, 230, 294)

    @property
    def is_bad_request_or_object(self) -> bool:
        return self.error_code in (100, 803) or (
            self.status_code == 400 and not self.is_token_invalid and not self.is_permission_error
        )

    @property
    def is_rate_limited(self) -> bool:
        return self.status_code == 429 or self.error_code in (4, 17, 32, 613)

    @property
    def classification(self) -> str:
        if self.is_token_invalid:
            return "token_invalid"
        if self.is_permission_error:
            return "permission_denied"
        if self.is_rate_limited:
            return "rate_limited"
        if self.is_bad_request_or_object:
            return "invalid_object_or_parameter"
        return "meta_api_error"

    def hint(self) -> str:
        if self.is_token_invalid:
            return (
                "Your Meta Unified Login access token has expired or been revoked. "
                "Reconnect Instagram from the Instagram accounts page."
            )
        if self.is_permission_error:
            return (
                "Verify Meta Login Config grants 'instagram_manage_messages' and 'instagram_basic', "
                "your user is a tester/approved for the app, and 'Allow access to messages' is enabled "
                "in Instagram app Settings → Messages and story replies → Message controls → Connected tools."
            )
        if self.error_code in (100, 803):
            return (
                "Meta rejected the account ID or requested field. Verify the stored ID is an Instagram "
                "Professional Account ID assigned in Unified Login (not a Facebook Page ID or System User ID). "
                "Run 'Check Diagnostics' on the Instagram accounts page to confirm."
            )
        if self.is_rate_limited:
            return "Meta Graph API rate limit reached. Wait a few minutes and try syncing again."
        return "Retry in a moment or run 'Check Diagnostics' on the Instagram accounts page to inspect permissions and account assignment."

    def formatted_detail(self) -> str:
        meta_parts = []
        if self.error_code is not None:
            meta_parts.append(f"code {self.error_code}")
        if self.error_subcode is not None:
            meta_parts.append(f"subcode {self.error_subcode}")
        suffix = f" (Meta {', '.join(meta_parts)})" if meta_parts else ""
        return f"{self.message}{suffix}"

    def to_payload(self) -> dict:
        return {
            "detail": self.formatted_detail(),
            "hint": self.hint(),
            "error_type": self.classification,
            "error_code": self.error_code,
            "error_subcode": self.error_subcode,
            "meta_status": self.status_code,
            "meta_error_type": self.error_type,
            "endpoint": self.endpoint,
            "fbtrace_id": self.fbtrace_id,
        }


def _graph_version() -> str:
    return (settings.INSTAGRAM_GRAPH_API_VERSION or "v22.0").strip().lstrip("/")


def _graph_base() -> str:
    return f"{UNIFIED_LOGIN_HOST}/{_graph_version()}"


def _is_safe_graph_url(url: str) -> bool:
    return isinstance(url, str) and url.startswith(f"{UNIFIED_LOGIN_HOST}/")


def _parse_meta_error(resp: httpx.Response, fallback: str, endpoint: str | None = None) -> MetaAPIError:
    err_code = None
    err_subcode = None
    err_type = None
    fbtrace_id = None
    message = fallback
    try:
        payload = resp.json()
        err = payload.get("error") or {}
        if isinstance(err, dict):
            raw_code = err.get("code")
            try:
                err_code = int(raw_code) if raw_code is not None else None
            except (TypeError, ValueError):
                err_code = None
            raw_subcode = err.get("error_subcode")
            try:
                err_subcode = int(raw_subcode) if raw_subcode is not None else None
            except (TypeError, ValueError):
                err_subcode = None
            err_type = str(err.get("type") or "") or None
            fbtrace_id = str(err.get("fbtrace_id") or "") or None
            msg = err.get("error_user_msg") or err.get("message")
            if msg:
                message = _sanitize_log_text(str(msg), max_len=300)
        elif payload.get("error_description"):
            message = _sanitize_log_text(str(payload["error_description"]), max_len=300)
    except Exception:
        pass
    return MetaAPIError(
        message,
        status_code=resp.status_code,
        error_code=err_code,
        error_subcode=err_subcode,
        error_type=err_type,
        fbtrace_id=fbtrace_id,
        endpoint=endpoint,
    )


def _safe_int(value, default: int = 0) -> int:
    try:
        return max(int(value), 0)
    except (TypeError, ValueError):
        return default


def _request_json(
    method: str,
    url: str,
    *,
    access_token: str | None = None,
    params: dict | None = None,
    json: dict | None = None,
    fallback_error: str = "Meta Graph API request failed.",
    endpoint_label: str = "graph",
) -> dict:
    headers = {}
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    try:
        resp = httpx.request(method, url, headers=headers, params=params, json=json, timeout=15.0)
    except (httpx.HTTPError, httpx.InvalidURL, OSError) as exc:
        logger.warning(
            "meta_api.network_error endpoint=%s method=%s exc=%s",
            endpoint_label,
            method,
            type(exc).__name__,
        )
        raise MetaAPIError(
            f"Network error contacting Meta Graph API: {type(exc).__name__}",
            endpoint=endpoint_label,
        ) from exc
    if resp.status_code >= 400:
        err = _parse_meta_error(resp, fallback_error, endpoint=endpoint_label)
        logger.warning(
            "meta_api.error endpoint=%s method=%s status=%s code=%s subcode=%s type=%s fbtrace_id=%s msg=%s",
            endpoint_label,
            method,
            err.status_code,
            err.error_code,
            err.error_subcode,
            err.error_type or "",
            err.fbtrace_id or "",
            _sanitize_log_text(err.message),
        )
        raise err
    try:
        payload = resp.json()
    except Exception as exc:
        logger.warning(
            "meta_api.invalid_json endpoint=%s method=%s status=%s",
            endpoint_label,
            method,
            resp.status_code,
        )
        raise MetaAPIError(
            "Invalid JSON response from Meta Graph API.",
            status_code=resp.status_code,
            endpoint=endpoint_label,
        ) from exc
    if not isinstance(payload, dict):
        raise MetaAPIError(
            "Unexpected response format from Meta Graph API.",
            status_code=resp.status_code,
            endpoint=endpoint_label,
        )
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
        endpoint_label="oauth_access_token",
    )
    access_token = data.get("access_token")
    if not isinstance(access_token, str) or not access_token.strip():
        raise MetaAPIError(
            "Meta did not return a System User access token.",
            endpoint="oauth_access_token",
        )
    logger.info(
        "meta_oauth.token_exchange_ok version=%s has_expires_in=%s",
        _graph_version(),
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
        endpoint_label="me_client_business_id",
    )
    biz_id = str(data.get("client_business_id") or "").strip()
    logger.info("meta_oauth.client_business_id_ok present=%s", bool(biz_id))
    return biz_id


def check_token_permissions(access_token: str) -> dict:
    payload = _request_json(
        "GET",
        f"{_graph_base()}/me/permissions",
        access_token=access_token,
        fallback_error="Failed to inspect granted Meta permissions.",
        endpoint_label="me_permissions",
    )
    raw = payload.get("data")
    granted: list[str] = []
    declined: list[str] = []
    if isinstance(raw, list):
        for entry in raw:
            if not isinstance(entry, dict):
                continue
            perm = str(entry.get("permission") or "").strip()
            perm_status = str(entry.get("status") or "").strip().lower()
            if not perm:
                continue
            if perm_status == "granted":
                granted.append(perm)
            elif perm_status:
                declined.append(perm)
    granted_set = set(granted)
    missing_for_dm = [p for p in REQUIRED_DM_PERMISSIONS if p not in granted_set]
    has_wrong_login_scope = "instagram_business_manage_messages" in granted_set and "instagram_manage_messages" not in granted_set
    return {
        "granted": sorted(granted_set),
        "declined": sorted(set(declined)),
        "missing_for_dm": missing_for_dm,
        "has_instagram_manage_messages": "instagram_manage_messages" in granted_set,
        "has_instagram_basic": "instagram_basic" in granted_set,
        "has_wrong_login_scope": has_wrong_login_scope,
    }


def fetch_instagram_profile(access_token: str, ig_user_id: str) -> dict:
    return _request_json(
        "GET",
        f"{_graph_base()}/{ig_user_id}",
        access_token=access_token,
        params={"fields": "id,username,name,profile_picture_url,followers_count"},
        fallback_error="Failed to fetch Instagram professional account profile.",
        endpoint_label="ig_profile",
    )


def fetch_assigned_instagram_accounts(access_token: str, *, enrich_profiles: bool = True) -> list[dict]:
    accounts: list[dict] = []
    next_url: str | None = f"{_graph_base()}/me/assigned_instagram_accounts"
    next_params: dict | None = {"fields": "id,username"}
    pages = 0
    while next_url and pages < 10:
        if not _is_safe_graph_url(next_url):
            break
        payload = _request_json(
            "GET",
            next_url,
            access_token=access_token,
            params=next_params,
            fallback_error="Failed to retrieve assigned Instagram accounts.",
            endpoint_label="assigned_instagram_accounts",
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
            if enrich_profiles:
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


def verify_assigned_account_id(access_token: str, ig_user_id: str) -> dict:
    assigned = fetch_assigned_instagram_accounts(access_token, enrich_profiles=False)
    assigned_ids = [a["ig_user_id"] for a in assigned]
    return {
        "matches_assigned_account": str(ig_user_id) in set(assigned_ids),
        "assigned_account_ids": assigned_ids,
        "assigned_count": len(assigned_ids),
    }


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
        endpoint_label="subscribed_apps_post",
    )
    return bool(data.get("success", True))


def fetch_webhook_subscription_status(access_token: str, ig_user_id: str) -> dict:
    data = _request_json(
        "GET",
        f"{_graph_base()}/{ig_user_id}/subscribed_apps",
        access_token=access_token,
        fallback_error="Failed to verify Instagram webhook subscriptions.",
        endpoint_label="subscribed_apps_get",
    )
    raw = data.get("data")
    apps = raw if isinstance(raw, list) else []
    subscribed_fields: list[str] = []
    for entry in apps:
        if not isinstance(entry, dict):
            continue
        fields = entry.get("subscribed_fields")
        if isinstance(fields, list):
            subscribed_fields.extend(str(f) for f in fields if f)
    return {
        "subscribed": len(apps) > 0,
        "app_count": len(apps),
        "subscribed_fields": sorted(set(subscribed_fields)),
    }


def diagnose_account_dm_access(account) -> dict:
    result: dict = {
        "account_id": str(account.id),
        "ig_user_id": account.ig_user_id,
        "username": account.username,
        "stored_status": account.status,
        "auth_flow": account.auth_provider or "meta_unified",
        "graph_api_host": UNIFIED_LOGIN_HOST,
        "graph_api_version": _graph_version(),
        "token_present": bool(account.encrypted_access_token),
        "token_decryptable": False,
        "token_valid": None,
        "permissions": None,
        "assigned_account_check": None,
        "webhook_subscription": None,
        "issues": [],
    }
    try:
        token = decrypt_secret(account.encrypted_access_token)
    except EncryptionConfigurationError as exc:
        result["issues"].append(str(exc))
        return result
    if not token:
        result["issues"].append("Stored access token could not be decrypted or is empty. Reconnect Instagram.")
        return result
    result["token_decryptable"] = True

    try:
        perm_info = check_token_permissions(token)
        result["permissions"] = perm_info
        result["token_valid"] = True
        if perm_info["has_wrong_login_scope"]:
            result["issues"].append(
                "Token has 'instagram_business_manage_messages' (Instagram Login scope) instead of "
                "'instagram_manage_messages' (Unified Login / Facebook Login for Business scope)."
            )
        elif perm_info["missing_for_dm"]:
            result["issues"].append(
                f"Missing required permission(s) for Unified Login DM sync: {', '.join(perm_info['missing_for_dm'])}."
            )
    except MetaAPIError as exc:
        if exc.is_token_invalid:
            result["token_valid"] = False
        result["permissions"] = {"error": exc.to_payload()}
        result["issues"].append(f"Permission check failed: {exc.formatted_detail()}")

    try:
        assigned_info = verify_assigned_account_id(token, account.ig_user_id)
        result["assigned_account_check"] = assigned_info
        if not assigned_info["matches_assigned_account"]:
            result["issues"].append(
                f"Stored ID '{account.ig_user_id}' was not found in /me/assigned_instagram_accounts. "
                "Verify it is an Instagram Professional Account ID (not a Facebook Page ID or System User ID)."
            )
    except MetaAPIError as exc:
        if exc.is_token_invalid:
            result["token_valid"] = False
        result["assigned_account_check"] = {"error": exc.to_payload()}
        result["issues"].append(f"Assigned account check failed: {exc.formatted_detail()}")

    try:
        webhook_info = fetch_webhook_subscription_status(token, account.ig_user_id)
        result["webhook_subscription"] = webhook_info
    except MetaAPIError as exc:
        result["webhook_subscription"] = {"error": exc.to_payload()}

    return result


def send_dm_message(
    access_token: str,
    ig_user_id: str,
    recipient_id: str,
    text: str,
    *,
    max_retries: int = 1,
) -> dict:
    node = ig_user_id or "me"
    last_exc: MetaAPIError | None = None
    for attempt in range(max_retries + 1):
        try:
            return _request_json(
                "POST",
                f"{_graph_base()}/{node}/messages",
                access_token=access_token,
                json={"recipient": {"id": recipient_id}, "message": {"text": text}},
                fallback_error="Failed to send Instagram DM via Meta Graph API.",
                endpoint_label="send_dm",
            )
        except MetaAPIError as exc:
            last_exc = exc
            is_transient = exc.status_code >= 500 or exc.is_rate_limited or (
                exc.error_code is None and "Network error" in exc.message
            )
            if attempt < max_retries and is_transient:
                logger.warning(
                    "meta_api.send_dm_retry attempt=%d status=%s code=%s",
                    attempt + 1,
                    exc.status_code,
                    exc.error_code,
                )
                time.sleep(0.4 * (attempt + 1))
                continue
            raise
    assert last_exc is not None
    raise last_exc


def send_public_comment_reply(access_token: str, comment_id: str, text: str) -> dict:
    return _request_json(
        "POST",
        f"{_graph_base()}/{comment_id}/replies",
        access_token=access_token,
        json={"message": text},
        fallback_error="Failed to post public Instagram comment reply.",
        endpoint_label="comment_reply",
    )


def send_private_comment_reply(access_token: str, ig_user_id: str, comment_id: str, text: str) -> dict:
    node = ig_user_id or "me"
    return _request_json(
        "POST",
        f"{_graph_base()}/{node}/messages",
        access_token=access_token,
        json={"recipient": {"comment_id": comment_id}, "message": {"text": text}},
        fallback_error="Failed to send private reply to Instagram comment.",
        endpoint_label="private_comment_reply",
    )


def _fetch_messages_for_conversation(
    access_token: str,
    conv_id: str,
    *,
    limit: int = 20,
    max_pages: int = 3,
) -> list[dict]:
    collected: list[dict] = []
    next_url: str | None = f"{_graph_base()}/{conv_id}/messages"
    next_params: dict | None = {
        "fields": "id,message,from,created_time",
        "limit": limit,
    }
    pages = 0
    while next_url and pages < max_pages:
        if not _is_safe_graph_url(next_url):
            break
        payload = _request_json(
            "GET",
            next_url,
            access_token=access_token,
            params=next_params,
            fallback_error="Failed to fetch Instagram conversation messages.",
            endpoint_label="conversation_messages",
        )
        raw_items = payload.get("data")
        if isinstance(raw_items, list):
            collected.extend(item for item in raw_items if isinstance(item, dict))
        paging = payload.get("paging")
        next_url = paging.get("next") if isinstance(paging, dict) else None
        next_params = None
        pages += 1
    return collected


def fetch_instagram_conversations(
    access_token: str,
    ig_user_id: str,
    *,
    limit: int = 20,
    max_pages: int = 3,
    max_seconds: float = 45.0,
) -> tuple[list[dict], dict]:
    full_fields = f"id,updated_time,participants{{id,username}},messages.limit({limit}){{id,message,from,created_time}}"
    minimal_fields = "id,updated_time,participants{id,username}"

    use_minimal_fields = False
    results: list[dict] = []
    pages_fetched = 0
    threads_skipped = 0
    truncated_by_budget = False
    started_at = time.monotonic()

    next_url: str | None = f"{_graph_base()}/{ig_user_id}/conversations"
    next_params: dict | None = {
        "platform": "instagram",
        "limit": limit,
        "fields": full_fields,
    }

    while next_url and pages_fetched < max_pages:
        if (time.monotonic() - started_at) >= max_seconds:
            truncated_by_budget = True
            logger.info("meta_dm_sync.budget_reached pages=%d threads=%d", pages_fetched, len(results))
            break
        if not _is_safe_graph_url(next_url):
            break
        try:
            payload = _request_json(
                "GET",
                next_url,
                access_token=access_token,
                params=next_params,
                fallback_error="Failed to fetch Instagram DM conversations.",
                endpoint_label="conversations",
            )
        except MetaAPIError as exc:
            # Retry once with minimal fields if nested messages/participants trigger error 100
            if pages_fetched == 0 and not use_minimal_fields and exc.error_code == 100:
                logger.info(
                    "meta_dm_sync.retry_minimal_fields code=%s subcode=%s",
                    exc.error_code,
                    exc.error_subcode,
                )
                use_minimal_fields = True
                next_params = {
                    "platform": "instagram",
                    "limit": limit,
                    "fields": minimal_fields,
                }
                payload = _request_json(
                    "GET",
                    next_url,
                    access_token=access_token,
                    params=next_params,
                    fallback_error="Failed to fetch Instagram DM conversations.",
                    endpoint_label="conversations_minimal",
                )
            else:
                raise

        pages_fetched += 1
        raw_convs = payload.get("data")
        if not isinstance(raw_convs, list):
            raw_convs = []

        for conv in raw_convs:
            if (time.monotonic() - started_at) >= max_seconds:
                truncated_by_budget = True
                break
            if not isinstance(conv, dict):
                threads_skipped += 1
                continue
            conv_copy = dict(conv)
            conv_id = _clean_text(conv_copy.get("id"))
            msg_container = conv_copy.get("messages")
            msg_data = msg_container.get("data") if isinstance(msg_container, dict) else None
            msg_paging = msg_container.get("paging") if isinstance(msg_container, dict) else None
            has_more_nested = bool(isinstance(msg_paging, dict) and msg_paging.get("next"))

            if conv_id and (not isinstance(msg_data, list) or len(msg_data) == 0 or use_minimal_fields):
                try:
                    if not isinstance(conv_copy.get("participants"), dict):
                        detail = _request_json(
                            "GET",
                            f"{_graph_base()}/{conv_id}",
                            access_token=access_token,
                            params={"fields": "id,participants{id,username}"},
                            fallback_error="Failed to fetch Instagram conversation participants.",
                            endpoint_label="conversation_detail",
                        )
                        if isinstance(detail.get("participants"), dict):
                            conv_copy["participants"] = detail["participants"]
                    fetched_msgs = _fetch_messages_for_conversation(access_token, conv_id, limit=limit)
                    conv_copy["messages"] = {"data": fetched_msgs}
                except MetaAPIError as exc:
                    if exc.is_token_invalid:
                        raise
                    threads_skipped += 1
                    logger.warning(
                        "meta_dm_sync.thread_fetch_skipped status=%s code=%s subcode=%s",
                        exc.status_code,
                        exc.error_code,
                        exc.error_subcode,
                    )
                    continue
            elif conv_id and has_more_nested:
                try:
                    extra_url = msg_paging["next"]
                    merged = list(msg_data)
                    extra_pages = 0
                    while extra_url and extra_pages < 2 and _is_safe_graph_url(extra_url):
                        extra_payload = _request_json(
                            "GET",
                            extra_url,
                            access_token=access_token,
                            fallback_error="Failed to paginate Instagram conversation messages.",
                            endpoint_label="conversation_messages_page",
                        )
                        extra_items = extra_payload.get("data")
                        if isinstance(extra_items, list):
                            merged.extend(item for item in extra_items if isinstance(item, dict))
                        ep = extra_payload.get("paging")
                        extra_url = ep.get("next") if isinstance(ep, dict) else None
                        extra_pages += 1
                    conv_copy["messages"] = {"data": merged}
                except MetaAPIError as exc:
                    if exc.is_token_invalid:
                        raise
                    logger.warning(
                        "meta_dm_sync.thread_pagination_skipped status=%s code=%s",
                        exc.status_code,
                        exc.error_code,
                    )
            results.append(conv_copy)

        if truncated_by_budget:
            break
        paging = payload.get("paging")
        next_url = paging.get("next") if isinstance(paging, dict) else None
        next_params = None

    return results, {
        "pages_fetched": pages_fetched,
        "threads_skipped": threads_skipped,
        "used_minimal_fields": use_minimal_fields,
        "truncated_by_budget": truncated_by_budget,
    }


def _parse_meta_time(value: str | None) -> datetime:
    if value:
        try:
            parsed = parse_datetime(str(value).strip())
            if parsed is not None:
                return _ensure_aware(parsed)
        except (ValueError, TypeError):
            pass
    return timezone.now()


def sync_account_messages(account, *, max_auto_replies: int = 5) -> dict:
    ig_user_id = _clean_text(account.ig_user_id)
    if not ig_user_id:
        raise MetaAPIError(
            "Stored Instagram account ID is missing. Please reconnect.",
            status_code=400,
            error_code=100,
            endpoint="validate_account",
        )
    if not account.encrypted_access_token:
        raise TokenDecryptionError(
            "No encrypted Instagram access token is stored for this account. Please reconnect."
        )
    token = decrypt_secret(account.encrypted_access_token)
    if not token:
        raise TokenDecryptionError(
            "Stored Instagram access token could not be decrypted with the current FIELD_ENCRYPTION_KEY."
        )

    if not account.webhook_subscribed:
        try:
            subscribed = subscribe_instagram_account(token, ig_user_id)
            if subscribed:
                account.webhook_subscribed = True
                account.save(update_fields=["webhook_subscribed"])
                logger.info("instagram.webhook_resubscribed account_id=%s", account.id)
        except MetaAPIError as exc:
            logger.warning(
                "instagram.webhook_resubscribe_failed account_id=%s status=%s code=%s",
                account.id,
                exc.status_code,
                exc.error_code,
            )

    try:
        threads, fetch_meta = fetch_instagram_conversations(token, ig_user_id)
    except MetaAPIError as exc:
        # Mark expired ONLY when Meta explicitly invalidates the token.
        # Never disconnect or wipe tokens on permission errors (200/10/230) or error 100.
        if exc.is_token_invalid:
            account.status = "expired"
            account.save(update_fields=["status"])
        raise

    thread_max_len = Conversation._meta.get_field("external_thread_id").max_length or 160
    customer_id_max_len = Conversation._meta.get_field("customer_ig_id").max_length or 128
    username_max_len = Conversation._meta.get_field("customer_username").max_length or 128
    name_max_len = Conversation._meta.get_field("customer_name").max_length or 255
    msg_id_max_len = Message._meta.get_field("external_message_id").max_length or 160

    conversations_synced = 0
    messages_created = 0
    auto_replies_triggered = 0
    threads_skipped = fetch_meta["threads_skipped"]

    for thread in threads:
        raw_participants = thread.get("participants")
        participants_list = raw_participants.get("data") if isinstance(raw_participants, dict) else []
        participants = [p for p in (participants_list or []) if isinstance(p, dict)]

        customer = next((p for p in participants if _clean_text(p.get("id")) != ig_user_id), None)
        if not customer and participants:
            customer = participants[0]

        customer_id = _clean_text((customer or {}).get("id"), customer_id_max_len)
        customer_username = _clean_text((customer or {}).get("username"), username_max_len)
        customer_name = _clean_text((customer or {}).get("name"), name_max_len)

        raw_msg_container = thread.get("messages")
        raw_msg_list = raw_msg_container.get("data") if isinstance(raw_msg_container, dict) else []
        raw_messages = [m for m in (raw_msg_list or []) if isinstance(m, dict)]

        if not customer_id:
            for m in raw_messages:
                frm = m.get("from")
                if not isinstance(frm, dict):
                    continue
                frm_id = _clean_text(frm.get("id"), customer_id_max_len)
                if frm_id and frm_id != ig_user_id:
                    customer_id = frm_id
                    customer_username = customer_username or _clean_text(frm.get("username"), username_max_len)
                    customer_name = customer_name or _clean_text(frm.get("name"), name_max_len)
                    break
        if not customer_id:
            threads_skipped += 1
            continue

        # Normalize external_thread_id to fit Conversation.external_thread_id (max_length=160)
        thread_id = _normalize_external_id(f"{ig_user_id}:{customer_id}", thread_max_len)

        try:
            with transaction.atomic():
                # Use filter().first() instead of get_or_create() because Conversation has no unique_together
                # constraint on (organization, external_thread_id) and webhooks may create concurrent rows.
                conv = (
                    Conversation.objects.filter(
                        organization=account.organization,
                        external_thread_id=thread_id,
                    )
                    .order_by("-last_message_at", "-created_at")
                    .first()
                )
                if conv is None:
                    conv = Conversation.objects.create(
                        organization=account.organization,
                        external_thread_id=thread_id,
                        instagram_account=account,
                        customer_ig_id=customer_id,
                        customer_username=customer_username or customer_id,
                        customer_name=customer_name,
                    )
                else:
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

                # Sort chronologically by parsed created_time rather than assuming Meta response order
                sortable_messages = [(_parse_meta_time(m.get("created_time")), m) for m in raw_messages]
                sortable_messages.sort(key=lambda pair: pair[0])

                thread_created = 0
                latest_new_incoming = None
                latest_new_incoming_ts = None
                for sent_ts, m in sortable_messages:
                    raw_mid = _clean_text(m.get("id"))
                    mid = _normalize_external_id(raw_mid, msg_id_max_len)
                    body = _clean_text(m.get("message"))
                    if not body:
                        continue
                    if mid and Message.objects.filter(conversation=conv, external_message_id=mid).exists():
                        continue
                    if raw_mid and raw_mid != mid and Message.objects.filter(
                        conversation=conv, external_message_id=raw_mid[:msg_id_max_len]
                    ).exists():
                        continue
                    frm = m.get("from")
                    sender_id = _clean_text(frm.get("id")) if isinstance(frm, dict) else ""
                    is_outgoing = sender_id == ig_user_id
                    msg = Message.objects.create(
                        conversation=conv,
                        external_message_id=mid,
                        sender_type="agent" if is_outgoing else "customer",
                        direction="outgoing" if is_outgoing else "incoming",
                        body=body,
                        delivery_status="delivered" if is_outgoing else "received",
                    )
                    Message.objects.filter(id=msg.id).update(sent_at=sent_ts)
                    msg.sent_at = sent_ts
                    thread_created += 1
                    if not is_outgoing:
                        latest_new_incoming = msg
                        latest_new_incoming_ts = sent_ts
                    else:
                        # An outgoing message came after any earlier incoming message in this batch.
                        latest_new_incoming = None
                        latest_new_incoming_ts = None
                    existing_last = _ensure_aware(conv.last_message_at) if conv.last_message_at else None
                    if not existing_last or sent_ts >= existing_last:
                        conv.last_message_preview = body[:200]
                        conv.last_message_at = sent_ts
                        conv.save(update_fields=["last_message_preview", "last_message_at"])

            messages_created += thread_created
            conversations_synced += 1

            # Trigger the shared automation engine for newly imported unanswered incoming DMs
            # (never for historical answered messages, duplicates, or outgoing messages).
            if (
                latest_new_incoming is not None
                and latest_new_incoming_ts is not None
                and auto_replies_triggered < max_auto_replies
            ):
                try:
                    from apps.automation.services import process_incoming_dm_automation

                    auto_res = process_incoming_dm_automation(
                        account=account,
                        conv=conv,
                        incoming_msg=latest_new_incoming,
                        sender_id=customer_id,
                        token=token,
                        source="dm_sync",
                    )
                    if auto_res.get("status") in ("sent", "draft_saved"):
                        auto_replies_triggered += 1
                except Exception as exc:
                    logger.exception(
                        "automation_failed stage=dm_sync_trigger account_id=%s conv_id=%s exc=%s",
                        account.id,
                        conv.id,
                        type(exc).__name__,
                    )
        except DatabaseError:
            threads_skipped += 1
            logger.exception(
                "meta_dm_sync.thread_db_error account_id=%s thread_id_len=%d",
                account.id,
                len(thread_id),
            )
            continue

    account.last_synced_at = timezone.now()
    account.save(update_fields=["last_synced_at"])
    return {
        "conversations_synced": conversations_synced,
        "messages_created": messages_created,
        "auto_replies_triggered": auto_replies_triggered,
        "threads_skipped": threads_skipped,
        "pages_fetched": fetch_meta["pages_fetched"],
        "truncated_by_budget": fetch_meta["truncated_by_budget"],
        "graph_api_version": _graph_version(),
        "auth_flow": account.auth_provider or "meta_unified",
    }
