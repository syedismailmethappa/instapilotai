from datetime import timedelta
import httpx
from django.conf import settings
from django.core import signing
from django.shortcuts import redirect
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.audit.services import record_audit
from apps.common.crypto import decrypt_secret, encrypt_secret
from apps.common.permissions import IsOrgAdminOrOwner, IsOrgMember, get_active_org_id, get_membership
from apps.organizations.models import Organization
from .models import InstagramAccount
from .services import build_oauth_url, fetch_profile, is_meta_configured


class InstagramAccountSerializer(serializers.ModelSerializer):
    ig_business_account_id = serializers.CharField(source="ig_user_id", read_only=True)
    is_active = serializers.SerializerMethodField()
    token_expired = serializers.SerializerMethodField()

    class Meta:
        model = InstagramAccount
        fields = [
            "id", "ig_user_id", "ig_business_account_id", "username", "name", "profile_picture_url",
            "account_type", "followers_count", "token_expires_at", "token_expired", "is_active", "status", "last_synced_at",
        ]

    def get_is_active(self, obj):
        return obj.status == "connected"

    def get_token_expired(self, obj):
        return bool(obj.token_expires_at and obj.token_expires_at <= timezone.now())


def _exchange_code_and_save(org: Organization, user, code: str) -> InstagramAccount:
    short_resp = httpx.post(
        "https://api.instagram.com/oauth/access_token",
        data={
            "client_id": settings.INSTAGRAM_APP_ID,
            "client_secret": settings.INSTAGRAM_APP_SECRET,
            "grant_type": "authorization_code",
            "redirect_uri": settings.INSTAGRAM_REDIRECT_URI,
            "code": code,
        },
        timeout=15.0,
    )
    short_resp.raise_for_status()
    short_data = short_resp.json()
    long_resp = httpx.get(
        "https://graph.instagram.com/access_token",
        params={
            "grant_type": "ig_exchange_token",
            "client_secret": settings.INSTAGRAM_APP_SECRET,
            "access_token": short_data["access_token"],
        },
        timeout=15.0,
    )
    long_resp.raise_for_status()
    long_data = long_resp.json()
    access_token = long_data["access_token"]
    profile = fetch_profile(access_token)
    expires_in = int(long_data.get("expires_in", 5184000))
    account, _ = InstagramAccount.objects.update_or_create(
        organization=org,
        ig_user_id=str(profile["id"]),
        defaults={
            "username": profile.get("username", ""),
            "name": profile.get("name", ""),
            "profile_picture_url": profile.get("profile_picture_url", ""),
            "account_type": profile.get("account_type", ""),
            "followers_count": profile.get("followers_count", 0) or 0,
            "encrypted_access_token": encrypt_secret(access_token),
            "token_expires_at": timezone.now() + timedelta(seconds=expires_in),
            "status": "connected",
            "last_synced_at": timezone.now(),
        },
    )
    record_audit(org, user, "instagram.connect", "instagram_account", str(account.id))
    return account


class InstagramStatusView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, _request):
        missing = [
            k for k in ("INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET", "INSTAGRAM_REDIRECT_URI", "INSTAGRAM_WEBHOOK_VERIFY_TOKEN")
            if not getattr(settings, k, "")
        ]
        return Response({"configured": is_meta_configured(), "missing_env": missing})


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
                {"detail": "Meta Instagram OAuth is not configured on this server."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        membership = get_membership(request)
        state = signing.dumps({"org_id": str(membership.organization_id), "user_id": str(request.user.id)}, salt="ig-oauth")
        return Response({"authorization_url": build_oauth_url(state), "state": state})

    def get(self, request):
        return self._build(request)

    def post(self, request):
        return self._build(request)


class InstagramCallbackView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        code = (request.query_params.get("code") or "").strip()
        state = (request.query_params.get("state") or "").strip()
        err = request.query_params.get("error_description") or request.query_params.get("error")
        if err:
            return redirect(f"{settings.FRONTEND_URL}/app/instagram?error=oauth_denied")
        if not code or not state or not is_meta_configured():
            return redirect(f"{settings.FRONTEND_URL}/app/instagram?error=missing_config")
        try:
            payload = signing.loads(state, salt="ig-oauth", max_age=600)
            org = Organization.objects.get(id=payload["org_id"])
            _exchange_code_and_save(org, None, code)
            return redirect(f"{settings.FRONTEND_URL}/app/instagram?connected=1")
        except Exception:
            return redirect(f"{settings.FRONTEND_URL}/app/instagram?error=token_exchange_failed")

    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response({"detail": "Authentication required."}, status=status.HTTP_401_UNAUTHORIZED)
        code = (request.data.get("code") or "").strip()
        if not code or not is_meta_configured():
            return Response({"detail": "Authorization code and Meta configuration are required."}, status=status.HTTP_400_BAD_REQUEST)
        membership = get_membership(request)
        if not membership or membership.role not in ("owner", "admin"):
            return Response({"detail": "Admin permissions required."}, status=status.HTTP_403_FORBIDDEN)
        try:
            account = _exchange_code_and_save(membership.organization, request.user, code)
        except Exception as exc:
            return Response({"detail": f"Instagram token exchange failed: {exc}"}, status=status.HTTP_502_BAD_GATEWAY)
        return Response(InstagramAccountSerializer(account).data, status=status.HTTP_201_CREATED)


class InstagramAccountDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def delete(self, request, account_id):
        membership = get_membership(request)
        account = InstagramAccount.objects.filter(id=account_id, organization=membership.organization).first()
        if not account:
            return Response({"detail": "Account not found."}, status=status.HTTP_404_NOT_FOUND)
        account.status = "disconnected"
        account.encrypted_access_token = ""
        account.save(update_fields=["status", "encrypted_access_token"])
        record_audit(membership.organization, request.user, "instagram.disconnect", "instagram_account", str(account.id))
        return Response(status=status.HTTP_204_NO_CONTENT)


class InstagramAccountSyncView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def post(self, request, account_id):
        membership = get_membership(request)
        account = InstagramAccount.objects.filter(id=account_id, organization=membership.organization, status="connected").first()
        if not account:
            return Response({"detail": "Connected account not found."}, status=status.HTTP_404_NOT_FOUND)
        token = decrypt_secret(account.encrypted_access_token)
        if not token:
            return Response({"detail": "Stored token could not be decrypted. Please reconnect."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            profile = fetch_profile(token)
        except Exception as exc:
            return Response({"detail": f"Meta Graph API sync failed: {exc}"}, status=status.HTTP_502_BAD_GATEWAY)
        account.username = profile.get("username", account.username)
        account.name = profile.get("name", account.name)
        account.profile_picture_url = profile.get("profile_picture_url", account.profile_picture_url)
        account.followers_count = profile.get("followers_count", account.followers_count) or 0
        account.last_synced_at = timezone.now()
        account.save()
        return Response(InstagramAccountSerializer(account).data)
