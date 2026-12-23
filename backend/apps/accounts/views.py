from datetime import timedelta
from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from apps.ai.models import AISettings
from apps.audit.services import record_audit
from apps.billing.models import Subscription
from apps.common.crypto import generate_opaque_token, sha256_hex
from apps.notifications.services import create_notification
from apps.organizations.models import Membership, Organization
from .models import User, VerificationToken
from .serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    UserSerializer,
)


def _issue_tokens(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


def _set_refresh_cookie(response: Response, refresh_token: str) -> Response:
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=settings.REFRESH_COOKIE_SECURE,
        samesite=settings.REFRESH_COOKIE_SAMESITE,
        max_age=int(timedelta(days=14).total_seconds()),
        path="/api/v1/auth/",
    )
    return response


def _clear_refresh_cookie(response: Response) -> Response:
    response.delete_cookie(key=settings.REFRESH_COOKIE_NAME, path="/api/v1/auth/")
    return response


def _provision_workspace(user: User, org_name: str = "") -> Organization:
    base_name = (org_name or "").strip() or f"{user.full_name or user.email.split('@')[0]}'s Workspace"
    slug_base = slugify(base_name) or "workspace"
    slug = f"{slug_base}-{str(user.id)[:6]}"
    org = Organization.objects.create(name=base_name, slug=slug, owner=user, brand_name=base_name)
    Membership.objects.create(user=user, organization=org, role="owner")
    AISettings.objects.create(
        organization=org,
        business_name=base_name,
        automation_mode="suggest",
        auto_mode_confirmed_at=None,
    )
    trial_end = timezone.now() + timedelta(days=settings.TRIAL_DAYS)
    Subscription.objects.create(
        organization=org,
        status="trialing",
        trial_started_at=timezone.now(),
        trial_ends_at=trial_end,
    )
    create_notification(
        org=org,
        user=user,
        title="Welcome to InstaPilot AI",
        message=f"Your {settings.TRIAL_DAYS}-day free trial is active. Suggest Mode is enabled by default for safety.",
        category="system",
        severity="success",
        action_url="/app/instagram",
    )
    return org


class RegisterView(APIView):
    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        name = (data.get("display_name") or data.get("full_name") or "").strip()
        user = User.objects.create_user(email=data["email"], password=data["password"], full_name=name)
        org = _provision_workspace(user, data.get("organization_name", ""))
        record_audit(org, user, "auth.register", "user", str(user.id))

        verify_token = generate_opaque_token(24)
        VerificationToken.objects.create(
            user=user,
            token_hash=sha256_hex(verify_token),
            purpose="verify_email",
            expires_at=timezone.now() + timedelta(days=2),
        )
        send_mail(
            subject="Verify your InstaPilot AI email",
            message=f"Verify your email: {settings.FRONTEND_URL}/verify-email?token={verify_token}",
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=True,
        )

        tokens = _issue_tokens(user)
        resp = Response(
            {
                "user": UserSerializer(user).data,
                "organization": {"id": str(org.id), "name": org.name, "slug": org.slug},
                **tokens,
            },
            status=status.HTTP_201_CREATED,
        )
        return _set_refresh_cookie(resp, tokens["refresh"])


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        tokens = _issue_tokens(user)
        resp = Response({"user": UserSerializer(user).data, **tokens})
        return _set_refresh_cookie(resp, tokens["refresh"])


class RefreshView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        raw_refresh = request.data.get("refresh") or request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if not raw_refresh:
            return Response({"detail": "Refresh token missing."}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            old_refresh = RefreshToken(raw_refresh)
            user_id = old_refresh.get("user_id")
            user = User.objects.filter(id=user_id, is_active=True).first()
            if not user:
                return Response({"detail": "User not found."}, status=status.HTTP_401_UNAUTHORIZED)
            old_refresh.blacklist()
            tokens = _issue_tokens(user)
        except TokenError:
            resp = Response({"detail": "Invalid or expired refresh token."}, status=status.HTTP_401_UNAUTHORIZED)
            return _clear_refresh_cookie(resp)
        resp = Response({"access": tokens["access"], "refresh": tokens["refresh"], "user": UserSerializer(user).data})
        return _set_refresh_cookie(resp, tokens["refresh"])


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        raw_refresh = request.data.get("refresh") or request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if raw_refresh:
            try:
                RefreshToken(raw_refresh).blacklist()
            except Exception:
                pass
        resp = Response({"detail": "Signed out successfully."})
        return _clear_refresh_cookie(resp)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not request.user.check_password(serializer.validated_data["current_password"]):
            return Response({"detail": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password", "updated_at"])
        return Response({"detail": "Password updated successfully."})


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        user = User.objects.filter(email=email, is_active=True).first()
        if user:
            raw_token = generate_opaque_token(24)
            VerificationToken.objects.create(
                user=user,
                token_hash=sha256_hex(raw_token),
                purpose="reset_password",
                expires_at=timezone.now() + timedelta(hours=1),
            )
            send_mail(
                subject="Reset your InstaPilot AI password",
                message=f"Reset link (expires in 1 hour): {settings.FRONTEND_URL}/reset-password?token={raw_token}",
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=True,
            )
        return Response({"detail": "If that account exists, password reset instructions have been sent."})


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        token_hash = sha256_hex(serializer.validated_data["token"])
        record = (
            VerificationToken.objects.filter(
                token_hash=token_hash, purpose="reset_password", used_at__isnull=True, expires_at__gt=timezone.now()
            )
            .select_related("user")
            .first()
        )
        if not record:
            return Response({"detail": "Invalid or expired reset token."}, status=status.HTTP_400_BAD_REQUEST)
        record.user.set_password(serializer.validated_data["password"])
        record.user.save(update_fields=["password", "updated_at"])
        record.used_at = timezone.now()
        record.save(update_fields=["used_at"])
        return Response({"detail": "Password reset successfully."})


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        raw_token = (request.data.get("token") or "").strip()
        if not raw_token:
            return Response({"detail": "Verification token is required."}, status=status.HTTP_400_BAD_REQUEST)
        record = (
            VerificationToken.objects.filter(
                token_hash=sha256_hex(raw_token),
                purpose="verify_email",
                used_at__isnull=True,
                expires_at__gt=timezone.now(),
            )
            .select_related("user")
            .first()
        )
        if not record:
            return Response({"detail": "Invalid or expired verification token."}, status=status.HTTP_400_BAD_REQUEST)
        record.user.email_verified = True
        record.user.save(update_fields=["email_verified", "updated_at"])
        record.used_at = timezone.now()
        record.save(update_fields=["used_at"])
        return Response({"detail": "Email verified successfully."})
