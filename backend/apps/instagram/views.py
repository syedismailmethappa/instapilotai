from datetime import timedelta
import logging
from urllib.parse import quote_plus
from django.conf import settings
from django.db import DatabaseError, transaction
from django.shortcuts import redirect
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.audit.services import record_audit
from apps.common.crypto import (
    EncryptionConfigurationError,
    TokenDecryptionError,
    decrypt_secret,
    encrypt_secret,
    generate_opaque_token,
    sha256_hex,
)
from apps.common.permissions import IsOrgAdminOrOwner, IsOrgMember, get_active_org_id, get_membership
from apps.organizations.models import Organization
from .models import InstagramAccount, InstagramOAuthState, InstagramPendingSelection
from .services import (
    MetaAPIError,
    _sanitize_log_text,
    build_oauth_url,
    diagnose_account_dm_access,
    exchange_code_for_token,
    fetch_assigned_instagram_accounts,
    fetch_client_business_id,
    fetch_instagram_profile,
    is_meta_configured,
    subscribe_instagram_account,
    sync_account_messages,
)

logger = logging.getLogger("apps.instagram")


class OAuthStateError(Exception):
    pass


class DuplicateConnectionError(Exception):
    pass


class InstagramAccountSerializer(serializers.ModelSerializer):
    ig_business_account_id = serializers.CharField(source="ig_user_id", read_only=True)
    is_active = serializers.SerializerMethodField()
    token_expired = serializers.SerializerMethodField()

    class Meta:
        model = InstagramAccount
        fields = [
            "id",
            "ig_user_id",
            "ig_business_account_id",
            "client_business_id",
            "username",
            "name",
            "profile_picture_url",
            "account_type",
            "followers_count",
            "webhook_subscribed",
            "auth_provider",
            "token_expires_at",
            "token_expired",
            "is_active",
            "status",
            "last_synced_at",
        ]

    def get_is_active(self, obj):
        return obj.status == "connected"

    def get_token_expired(self, obj):
        return bool(obj.token_expires_at and obj.token_expires_at <= timezone.now())


def _frontend_base() -> str:
    return (getattr(settings, "FRONTEND_URL", "") or "").rstrip("/")


def _parse_token_expiry(expires_in):
    if expires_in in (None, "", 0, "0"):
        return None
    try:
        seconds = int(expires_in)
    except (TypeError, ValueError):
        return None
    return timezone.now() + timedelta(seconds=seconds) if seconds > 0 else None


def _sanitize_profile_picture_url(raw_url: str) -> str:
    url = str(raw_url or "").strip()
    max_len = InstagramAccount._meta.get_field("profile_picture_url").max_length or 200
    if not url or len(url) > max_len:
        return ""
    return url


def _safe_int(value, default: int = 0) -> int:
    try:
        return max(int(value), 0)
    except (TypeError, ValueError):
        return default


def _safe_record_audit(org, user, action: str, resource_type: str, resource_id: str, metadata: dict | None = None):
    try:
        record_audit(org, user, action, resource_type, resource_id, metadata=metadata)
    except Exception as exc:
        logger.warning("instagram.audit_log_failed action=%s exc=%s", action, type(exc).__name__)


def _consume_oauth_state(raw_state: str, user=None, org: Organization | None = None) -> InstagramOAuthState:
    if not raw_state:
        raise OAuthStateError("Missing OAuth state.")
    state_hash = sha256_hex(raw_state)
    with transaction.atomic():
        state_obj = (
            InstagramOAuthState.objects.select_for_update()
            .select_related("organization", "user")
            .filter(state_hash=state_hash)
            .first()
        )
        if not state_obj:
            raise OAuthStateError("Invalid OAuth state.")
        if state_obj.consumed_at is not None:
            raise OAuthStateError("OAuth state has already been used.")
        if state_obj.expires_at <= timezone.now():
            raise OAuthStateError("OAuth state has expired.")
        if user is not None and state_obj.user_id != user.id:
            raise OAuthStateError("OAuth state does not belong to the authenticated user.")
        if org is not None and state_obj.organization_id != org.id:
            raise OAuthStateError("OAuth state does not belong to the active organization.")
        state_obj.consumed_at = timezone.now()
        state_obj.save(update_fields=["consumed_at"])
        return state_obj


def _connect_assigned_account(
    org: Organization,
    user,
    account_meta: dict,
    access_token: str,
    client_business_id: str,
    token_expires_at,
) -> InstagramAccount:
    ig_id = str(account_meta.get("ig_user_id") or account_meta.get("id") or "").strip()
    if not ig_id:
        raise MetaAPIError("Selected Instagram account is missing an ID.")

    conflict = (
        InstagramAccount.objects.filter(ig_user_id=ig_id, status="connected")
        .exclude(organization=org)
        .exists()
    )
    if conflict:
        raise DuplicateConnectionError(
            "This Instagram account is already connected to another workspace. Disconnect it there first."
        )

    webhook_subscribed = False
    try:
        webhook_subscribed = subscribe_instagram_account(access_token, ig_id)
    except MetaAPIError as exc:
        logger.warning(
            "instagram.webhook_subscribe_failed status=%s code=%s",
            exc.status_code,
            exc.error_code,
        )
        webhook_subscribed = False

    encrypted_token = encrypt_secret(access_token)
    account, _ = InstagramAccount.objects.update_or_create(
        organization=org,
        ig_user_id=ig_id,
        defaults={
            "client_business_id": str(client_business_id or "")[:128],
            "username": str(account_meta.get("username") or "")[:128],
            "name": str(account_meta.get("name") or "")[:255],
            "profile_picture_url": _sanitize_profile_picture_url(account_meta.get("profile_picture_url") or ""),
            "account_type": str(account_meta.get("account_type") or "BUSINESS")[:64],
            "followers_count": _safe_int(account_meta.get("followers_count"), 0),
            "encrypted_access_token": encrypted_token,
            "token_expires_at": token_expires_at,
            "status": "connected",
            "webhook_subscribed": webhook_subscribed,
            "auth_provider": "meta_unified",
            "last_synced_at": timezone.now(),
        },
    )
    _safe_record_audit(
        org,
        user,
        "instagram.connect",
        "instagram_account",
        str(account.id),
        metadata={"ig_user_id": ig_id, "client_business_id": client_business_id},
    )
    logger.info("instagram.account_connected webhook_subscribed=%s", webhook_subscribed)
    return account


def _safe_error_redirect(code: str, description: str = ""):
    base = f"{_frontend_base()}/app/instagram?error={quote_plus(code)}"
    if description:
        base += f"&error_description={quote_plus(description[:240])}"
    return redirect(base)


class InstagramStatusView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, _request):
        required_vars = (
            "META_APP_ID",
            "META_APP_SECRET",
            "META_LOGIN_CONFIG_ID",
            "INSTAGRAM_REDIRECT_URI",
            "INSTAGRAM_WEBHOOK_VERIFY_TOKEN",
        )
        missing = [k for k in required_vars if not getattr(settings, k, "")]
        encryption_configured = bool((getattr(settings, "FIELD_ENCRYPTION_KEY", "") or "").strip())
        if not settings.DEBUG and not encryption_configured:
            missing.append("FIELD_ENCRYPTION_KEY")
        return Response(
            {
                "configured": is_meta_configured() and (settings.DEBUG or encryption_configured),
                "encryption_configured": encryption_configured,
                "auth_flow": "meta_unified",
                "graph_api_version": settings.INSTAGRAM_GRAPH_API_VERSION,
                "missing_env": missing,
            }
        )


class InstagramAccountsView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        accounts = InstagramAccount.objects.filter(organization_id=org_id).exclude(status="disconnected")
        return Response(InstagramAccountSerializer(accounts, many=True).data)


class InstagramConnectView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def _build(self, request):
        if not is_meta_configured():
            return Response(
                {"detail": "Meta Unified Login is not configured on this server."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        membership = get_membership(request)
        raw_state = generate_opaque_token(32)
        InstagramOAuthState.objects.create(
            state_hash=sha256_hex(raw_state),
            organization=membership.organization,
            user=request.user,
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        logger.info("instagram.oauth_connect_started org_id=%s", membership.organization_id)
        return Response({"authorization_url": build_oauth_url(raw_state), "state": raw_state})

    def get(self, request):
        return self._build(request)

    def post(self, request):
        return self._build(request)


class InstagramCallbackView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        try:
            code = (request.query_params.get("code") or "").strip()
            state = (request.query_params.get("state") or "").strip()
            err = (request.query_params.get("error") or request.query_params.get("error_reason") or "").strip()
            err_desc = (request.query_params.get("error_description") or "").strip()

            logger.info(
                "instagram.callback_received has_code=%s has_state=%s has_error=%s",
                bool(code),
                bool(state),
                bool(err),
            )

            if err:
                if state:
                    try:
                        _consume_oauth_state(state)
                    except (OAuthStateError, DatabaseError) as exc:
                        logger.warning("instagram.callback_error_state_consume_failed exc=%s", type(exc).__name__)
                return _safe_error_redirect("oauth_denied", err_desc or err)

            if not is_meta_configured():
                logger.warning("instagram.callback_missing_config")
                return _safe_error_redirect("missing_config")

            if not state:
                logger.warning("instagram.callback_missing_state")
                return _safe_error_redirect("invalid_state", "Missing OAuth state parameter.")

            try:
                state_obj = _consume_oauth_state(state)
                logger.info("instagram.callback_state_ok org_id=%s", state_obj.organization_id)
            except OAuthStateError as exc:
                logger.warning("instagram.callback_state_invalid reason=%s", str(exc))
                return _safe_error_redirect("invalid_state", str(exc))
            except DatabaseError as exc:
                logger.error("instagram.callback_state_db_error exc=%s", type(exc).__name__)
                return _safe_error_redirect(
                    "database_error",
                    "Database error validating OAuth session. Ensure migrations have been applied.",
                )

            if not code:
                logger.warning("instagram.callback_missing_code")
                return _safe_error_redirect("missing_code", "Authorization code was not returned by Meta.")

            try:
                token_data = exchange_code_for_token(code)
                access_token = token_data["access_token"]
                token_expires_at = _parse_token_expiry(token_data.get("expires_in"))
            except MetaAPIError as exc:
                logger.warning(
                    "instagram.callback_token_exchange_failed status=%s code=%s",
                    exc.status_code,
                    exc.error_code,
                )
                return _safe_error_redirect("token_exchange_failed", exc.message)
            except Exception as exc:
                logger.error("instagram.callback_token_exchange_unexpected exc=%s", type(exc).__name__)
                return _safe_error_redirect(
                    "token_exchange_failed",
                    "Unexpected error exchanging Meta authorization code.",
                )

            client_business_id = ""
            try:
                client_business_id = fetch_client_business_id(access_token)
            except MetaAPIError as exc:
                if exc.is_token_invalid:
                    logger.warning(
                        "instagram.callback_business_id_token_invalid status=%s code=%s",
                        exc.status_code,
                        exc.error_code,
                    )
                    return _safe_error_redirect("token_exchange_failed", exc.message)
                logger.warning(
                    "instagram.callback_business_id_skipped status=%s code=%s",
                    exc.status_code,
                    exc.error_code,
                )

            try:
                assigned_accounts = fetch_assigned_instagram_accounts(access_token)
            except MetaAPIError as exc:
                logger.warning(
                    "instagram.callback_assigned_accounts_failed status=%s code=%s",
                    exc.status_code,
                    exc.error_code,
                )
                return _safe_error_redirect("token_exchange_failed", exc.message)
            except Exception as exc:
                logger.error("instagram.callback_assigned_accounts_unexpected exc=%s", type(exc).__name__)
                return _safe_error_redirect(
                    "token_exchange_failed",
                    "Unexpected error retrieving assigned Instagram accounts.",
                )

            if not assigned_accounts:
                logger.info("instagram.callback_no_assigned_accounts")
                return _safe_error_redirect(
                    "no_assigned_accounts",
                    "No assigned Instagram Professional accounts were shared in Meta Unified Login.",
                )

            if len(assigned_accounts) == 1:
                try:
                    account = _connect_assigned_account(
                        state_obj.organization,
                        state_obj.user,
                        assigned_accounts[0],
                        access_token,
                        client_business_id,
                        token_expires_at,
                    )
                except DuplicateConnectionError as exc:
                    logger.warning("instagram.callback_duplicate_account")
                    return _safe_error_redirect("account_already_connected", str(exc))
                except EncryptionConfigurationError as exc:
                    logger.error("instagram.callback_encryption_error exc=%s", type(exc).__name__)
                    return _safe_error_redirect("encryption_error", str(exc))
                except DatabaseError as exc:
                    logger.error("instagram.callback_db_error exc=%s", type(exc).__name__)
                    return _safe_error_redirect(
                        "database_error",
                        "Unable to save the connected Instagram account. Verify PostgreSQL migrations.",
                    )
                except MetaAPIError as exc:
                    logger.warning(
                        "instagram.callback_connect_meta_error status=%s code=%s",
                        exc.status_code,
                        exc.error_code,
                    )
                    return _safe_error_redirect("token_exchange_failed", exc.message)
                return redirect(
                    f"{_frontend_base()}/app/instagram?connected=1&username={quote_plus(account.username or account.ig_user_id)}"
                )

            try:
                encrypted_token = encrypt_secret(access_token)
                selection = InstagramPendingSelection.objects.create(
                    organization=state_obj.organization,
                    user=state_obj.user,
                    client_business_id=str(client_business_id or "")[:128],
                    encrypted_access_token=encrypted_token,
                    token_expires_at=token_expires_at,
                    accounts_json=assigned_accounts,
                    expires_at=timezone.now() + timedelta(minutes=10),
                )
                logger.info("instagram.callback_selection_created count=%d", len(assigned_accounts))
            except EncryptionConfigurationError as exc:
                logger.error("instagram.callback_selection_encryption_error exc=%s", type(exc).__name__)
                return _safe_error_redirect("encryption_error", str(exc))
            except DatabaseError as exc:
                logger.error("instagram.callback_selection_db_error exc=%s", type(exc).__name__)
                return _safe_error_redirect(
                    "database_error",
                    "Unable to save account selection session. Verify PostgreSQL migrations.",
                )
            return redirect(f"{_frontend_base()}/app/instagram?selection_id={selection.id}")
        except Exception as exc:
            logger.error("instagram.callback_unhandled_error exc=%s", type(exc).__name__)
            return _safe_error_redirect(
                "token_exchange_failed",
                "Unexpected error completing Meta authorization.",
            )

    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({"detail": "Authentication required."}, status=status.HTTP_401_UNAUTHORIZED)
        membership = get_membership(request)
        if not membership or membership.role not in ("owner", "admin"):
            return Response({"detail": "Admin permissions required."}, status=status.HTTP_403_FORBIDDEN)
        if not is_meta_configured():
            return Response({"detail": "Meta Unified Login is not configured."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        code = (request.data.get("code") or "").strip()
        state = (request.data.get("state") or "").strip()
        requested_ig_id = str(request.data.get("ig_user_id") or "").strip()
        if not code or not state:
            return Response({"detail": "Authorization code and state are required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            _consume_oauth_state(state, user=request.user, org=membership.organization)
        except OAuthStateError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except DatabaseError as exc:
            logger.error("instagram.callback_post_state_db_error exc=%s", type(exc).__name__)
            return Response(
                {"detail": "Database error validating OAuth session."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            token_data = exchange_code_for_token(code)
            access_token = token_data["access_token"]
            token_expires_at = _parse_token_expiry(token_data.get("expires_in"))
        except MetaAPIError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_502_BAD_GATEWAY)

        client_business_id = ""
        try:
            client_business_id = fetch_client_business_id(access_token)
        except MetaAPIError as exc:
            if exc.is_token_invalid:
                return Response({"detail": exc.message}, status=status.HTTP_502_BAD_GATEWAY)
            logger.warning(
                "instagram.callback_post_business_id_skipped status=%s code=%s",
                exc.status_code,
                exc.error_code,
            )

        try:
            assigned_accounts = fetch_assigned_instagram_accounts(access_token)
        except MetaAPIError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_502_BAD_GATEWAY)

        if not assigned_accounts:
            return Response(
                {"detail": "No assigned Instagram Professional accounts were returned by Meta."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target_meta = None
        if requested_ig_id:
            target_meta = next((a for a in assigned_accounts if a["ig_user_id"] == requested_ig_id), None)
            if not target_meta:
                return Response(
                    {"detail": "Requested Instagram account is not in the assigned accounts list."},
                    status=status.HTTP_404_NOT_FOUND,
                )
        elif len(assigned_accounts) == 1:
            target_meta = assigned_accounts[0]

        if target_meta is not None:
            try:
                account = _connect_assigned_account(
                    membership.organization,
                    request.user,
                    target_meta,
                    access_token,
                    client_business_id,
                    token_expires_at,
                )
            except DuplicateConnectionError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
            except EncryptionConfigurationError as exc:
                logger.error("instagram.callback_post_encryption_error exc=%s", type(exc).__name__)
                return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            except DatabaseError as exc:
                logger.error("instagram.callback_post_db_error exc=%s", type(exc).__name__)
                return Response(
                    {"detail": "Unable to save the connected Instagram account."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            except MetaAPIError as exc:
                return Response({"detail": exc.message}, status=status.HTTP_502_BAD_GATEWAY)
            return Response(InstagramAccountSerializer(account).data, status=status.HTTP_201_CREATED)

        try:
            encrypted_token = encrypt_secret(access_token)
            selection = InstagramPendingSelection.objects.create(
                organization=membership.organization,
                user=request.user,
                client_business_id=str(client_business_id or "")[:128],
                encrypted_access_token=encrypted_token,
                token_expires_at=token_expires_at,
                accounts_json=assigned_accounts,
                expires_at=timezone.now() + timedelta(minutes=10),
            )
        except EncryptionConfigurationError as exc:
            logger.error("instagram.callback_post_selection_encryption_error exc=%s", type(exc).__name__)
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except DatabaseError as exc:
            logger.error("instagram.callback_post_selection_db_error exc=%s", type(exc).__name__)
            return Response(
                {"detail": "Unable to save account selection session."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response(
            {
                "selection_required": True,
                "selection_id": str(selection.id),
                "client_business_id": client_business_id,
                "accounts": assigned_accounts,
            },
            status=status.HTTP_200_OK,
        )


class InstagramSelectionDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def get(self, request, selection_id):
        membership = get_membership(request)
        selection = InstagramPendingSelection.objects.filter(
            id=selection_id,
            organization=membership.organization,
            user=request.user,
        ).first()
        if not selection:
            return Response({"detail": "Account selection session not found."}, status=status.HTTP_404_NOT_FOUND)
        if selection.consumed_at is not None:
            return Response({"detail": "This account selection session has already been completed."}, status=status.HTTP_410_GONE)
        if selection.expires_at <= timezone.now():
            return Response({"detail": "Account selection session expired. Please reconnect Instagram."}, status=status.HTTP_410_GONE)

        connected_ids = set(
            InstagramAccount.objects.filter(organization=membership.organization, status="connected")
            .values_list("ig_user_id", flat=True)
        )
        accounts = [
            {
                "ig_user_id": a.get("ig_user_id", ""),
                "username": a.get("username", ""),
                "name": a.get("name", ""),
                "profile_picture_url": a.get("profile_picture_url", ""),
                "account_type": a.get("account_type", "BUSINESS"),
                "followers_count": a.get("followers_count", 0),
                "already_connected": a.get("ig_user_id", "") in connected_ids,
            }
            for a in (selection.accounts_json or [])
        ]
        return Response(
            {
                "selection_id": str(selection.id),
                "client_business_id": selection.client_business_id,
                "accounts": accounts,
            }
        )


class InstagramSelectionConnectView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def post(self, request, selection_id):
        membership = get_membership(request)
        raw_ids = request.data.get("ig_user_ids")
        if raw_ids is None and request.data.get("ig_user_id"):
            raw_ids = [request.data.get("ig_user_id")]
        selected_ids = [str(x).strip() for x in (raw_ids or []) if str(x).strip()]
        if not selected_ids:
            return Response({"detail": "Select at least one Instagram account to connect."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            with transaction.atomic():
                selection = (
                    InstagramPendingSelection.objects.select_for_update()
                    .filter(id=selection_id, organization=membership.organization, user=request.user)
                    .first()
                )
                if not selection:
                    return Response({"detail": "Account selection session not found."}, status=status.HTTP_404_NOT_FOUND)
                if selection.consumed_at is not None:
                    return Response({"detail": "This account selection session has already been completed."}, status=status.HTTP_410_GONE)
                if selection.expires_at <= timezone.now():
                    return Response({"detail": "Account selection session expired. Please reconnect Instagram."}, status=status.HTTP_410_GONE)

                available_by_id = {
                    str(a.get("ig_user_id") or ""): a for a in (selection.accounts_json or []) if a.get("ig_user_id")
                }
                chosen = [available_by_id[i] for i in selected_ids if i in available_by_id]
                if not chosen:
                    return Response({"detail": "Selected Instagram account(s) were not found in this authorization."}, status=status.HTTP_400_BAD_REQUEST)

                access_token = decrypt_secret(selection.encrypted_access_token)
                if not access_token:
                    return Response({"detail": "Authorization token could not be decrypted. Please reconnect."}, status=status.HTTP_400_BAD_REQUEST)

                connected = []
                for item in chosen:
                    try:
                        acc = _connect_assigned_account(
                            membership.organization,
                            request.user,
                            item,
                            access_token,
                            selection.client_business_id,
                            selection.token_expires_at,
                        )
                    except DuplicateConnectionError as exc:
                        return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
                    except EncryptionConfigurationError as exc:
                        return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
                    except MetaAPIError as exc:
                        return Response({"detail": exc.message}, status=status.HTTP_502_BAD_GATEWAY)
                    connected.append(acc)

                selection.consumed_at = timezone.now()
                selection.encrypted_access_token = ""
                selection.save(update_fields=["consumed_at", "encrypted_access_token"])
        except EncryptionConfigurationError as exc:
            logger.error("instagram.selection_encryption_error exc=%s", type(exc).__name__)
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except DatabaseError as exc:
            logger.error("instagram.selection_db_error exc=%s", type(exc).__name__)
            return Response(
                {"detail": "Unable to save selected Instagram accounts."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {"connected_accounts": InstagramAccountSerializer(connected, many=True).data},
            status=status.HTTP_201_CREATED,
        )


class InstagramAccountDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def delete(self, request, account_id):
        membership = get_membership(request)
        account = InstagramAccount.objects.filter(id=account_id, organization=membership.organization).first()
        if not account:
            return Response({"detail": "Account not found."}, status=status.HTTP_404_NOT_FOUND)
        account.status = "disconnected"
        account.encrypted_access_token = ""
        account.webhook_subscribed = False
        account.save(update_fields=["status", "encrypted_access_token", "webhook_subscribed"])
        _safe_record_audit(membership.organization, request.user, "instagram.disconnect", "instagram_account", str(account.id))
        return Response(status=status.HTTP_204_NO_CONTENT)


class InstagramAccountSyncView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def post(self, request, account_id):
        membership = get_membership(request)
        account = InstagramAccount.objects.filter(
            id=account_id, organization=membership.organization, status="connected"
        ).first()
        if not account:
            return Response({"detail": "Connected account not found."}, status=status.HTTP_404_NOT_FOUND)
        try:
            token = decrypt_secret(account.encrypted_access_token)
        except EncryptionConfigurationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        if not token:
            return Response({"detail": "Stored token could not be decrypted. Please reconnect."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            profile = fetch_instagram_profile(token, account.ig_user_id)
        except MetaAPIError as exc:
            if exc.is_token_invalid:
                account.status = "expired"
                account.save(update_fields=["status"])
                return Response(
                    {"detail": "Instagram credentials have expired or been revoked. Please reconnect."},
                    status=status.HTTP_401_UNAUTHORIZED,
                )
            return Response({"detail": exc.message}, status=status.HTTP_502_BAD_GATEWAY)

        try:
            if not account.webhook_subscribed:
                account.webhook_subscribed = subscribe_instagram_account(token, account.ig_user_id)
        except MetaAPIError:
            pass

        account.username = str(profile.get("username", account.username) or "")[:128]
        account.name = str(profile.get("name", account.name) or "")[:255]
        if profile.get("profile_picture_url"):
            sanitized_url = _sanitize_profile_picture_url(profile.get("profile_picture_url"))
            if sanitized_url:
                account.profile_picture_url = sanitized_url
        account.followers_count = _safe_int(profile.get("followers_count", account.followers_count), 0)
        account.last_synced_at = timezone.now()
        account.save()
        return Response(InstagramAccountSerializer(account).data)


class InstagramAccountDiagnosticsView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request, account_id):
        org_id = get_active_org_id(request)
        account = InstagramAccount.objects.filter(
            id=account_id, organization_id=org_id
        ).exclude(status="disconnected").first()
        if not account:
            return Response({"detail": "Connected account not found."}, status=status.HTTP_404_NOT_FOUND)
        logger.info(
            "instagram.diagnostics_started account_id=%s ig_user_id=%s",
            account.id,
            account.ig_user_id,
        )
        diagnostics = diagnose_account_dm_access(account)
        logger.info(
            "instagram.diagnostics_completed account_id=%s token_valid=%s issue_count=%d",
            account.id,
            diagnostics.get("token_valid"),
            len(diagnostics.get("issues") or []),
        )
        return Response(diagnostics, status=status.HTTP_200_OK)


class InstagramAccountSyncMessagesView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def post(self, request, account_id):
        org_id = get_active_org_id(request)
        account = InstagramAccount.objects.filter(
            id=account_id, organization_id=org_id, status="connected"
        ).first()
        if not account:
            return Response({"detail": "Connected account not found."}, status=status.HTTP_404_NOT_FOUND)
        logger.info(
            "instagram.sync_messages_started account_id=%s ig_user_id=%s auth_flow=%s",
            account.id,
            account.ig_user_id,
            account.auth_provider or "meta_unified",
        )
        try:
            summary = sync_account_messages(account)
        except TokenDecryptionError as exc:
            logger.warning(
                "instagram.sync_messages_decryption_failed account_id=%s ig_user_id=%s detail=%s",
                account.id,
                account.ig_user_id,
                _sanitize_log_text(str(exc)),
            )
            return Response(
                {
                    "detail": str(exc),
                    "error_type": "token_decryption_failed",
                    "hint": (
                        "Verify FIELD_ENCRYPTION_KEY has not changed since this account was connected, "
                        "or reconnect Instagram to store a fresh encrypted token."
                    ),
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )
        except EncryptionConfigurationError as exc:
            logger.exception(
                "instagram.sync_messages_encryption_config_error account_id=%s exc=%s",
                account.id,
                type(exc).__name__,
            )
            return Response(
                {
                    "detail": str(exc),
                    "error_type": "encryption_error",
                    "hint": "Verify FIELD_ENCRYPTION_KEY is configured in the backend environment.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except DatabaseError as exc:
            logger.exception(
                "instagram.sync_messages_db_error account_id=%s exc=%s",
                account.id,
                type(exc).__name__,
            )
            return Response(
                {
                    "detail": f"Database error while saving synced Instagram DMs ({type(exc).__name__}).",
                    "error_type": "database_error",
                    "hint": "Verify PostgreSQL is reachable and all migrations are applied.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except MetaAPIError as exc:
            logger.warning(
                "instagram.sync_messages_failed account_id=%s ig_user_id=%s status=%s code=%s subcode=%s classification=%s endpoint=%s fbtrace_id=%s msg=%s",
                account.id,
                account.ig_user_id,
                exc.status_code,
                exc.error_code,
                exc.error_subcode,
                exc.classification,
                exc.endpoint or "",
                exc.fbtrace_id or "",
                _sanitize_log_text(exc.message),
            )
            if exc.is_token_invalid:
                http_status = status.HTTP_401_UNAUTHORIZED
            elif exc.is_permission_error:
                http_status = status.HTTP_403_FORBIDDEN
            elif exc.is_rate_limited:
                http_status = status.HTTP_429_TOO_MANY_REQUESTS
            elif exc.is_bad_request_or_object:
                http_status = status.HTTP_400_BAD_REQUEST
            else:
                http_status = status.HTTP_502_BAD_GATEWAY
            return Response(exc.to_payload(), status=http_status)
        except Exception as exc:
            logger.exception(
                "instagram.sync_messages_unexpected_error account_id=%s ig_user_id=%s exc=%s",
                account.id,
                account.ig_user_id,
                type(exc).__name__,
            )
            return Response(
                {
                    "detail": f"Unexpected error during Instagram DM synchronization ({type(exc).__name__}).",
                    "error_type": "unexpected_sync_error",
                    "hint": "Check Render backend logs for the full traceback under 'instagram.sync_messages_unexpected_error'.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        logger.info(
            "instagram.sync_messages_ok account_id=%s conversations=%d messages_created=%d skipped=%d pages=%d truncated=%s",
            account.id,
            summary["conversations_synced"],
            summary["messages_created"],
            summary["threads_skipped"],
            summary["pages_fetched"],
            summary.get("truncated_by_budget", False),
        )
        return Response(summary, status=status.HTTP_200_OK)
