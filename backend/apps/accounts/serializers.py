from rest_framework import serializers
from apps.organizations.models import Membership
from .models import User


class UserSerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(source="full_name", required=False, allow_blank=True)
    email_verified_at = serializers.SerializerMethodField()
    active_organization = serializers.SerializerMethodField()
    active_organization_name = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "display_name",
            "avatar_url",
            "email_verified",
            "email_verified_at",
            "active_organization",
            "active_organization_name",
            "role",
            "is_staff",
            "created_at",
        ]
        read_only_fields = ["id", "email", "email_verified", "email_verified_at", "is_staff", "created_at"]

    def _active_membership(self, obj):
        if hasattr(obj, "_cached_membership"):
            return obj._cached_membership
        m = (
            Membership.objects.filter(user=obj, is_active=True)
            .select_related("organization")
            .order_by("created_at")
            .first()
        )
        obj._cached_membership = m
        return m

    def get_email_verified_at(self, obj):
        return obj.updated_at.isoformat() if obj.email_verified else None

    def get_active_organization(self, obj):
        m = self._active_membership(obj)
        return str(m.organization_id) if m else None

    def get_active_organization_name(self, obj):
        m = self._active_membership(obj)
        return m.organization.name if m else None

    def get_role(self, obj):
        m = self._active_membership(obj)
        return m.role if m else "viewer"


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(min_length=8, write_only=True)
    full_name = serializers.CharField(max_length=255, required=False, allow_blank=True)
    display_name = serializers.CharField(max_length=255, required=False, allow_blank=True)
    organization_name = serializers.CharField(max_length=255, required=False, allow_blank=True)

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        from django.contrib.auth import authenticate

        email = attrs["email"].strip().lower()
        user = authenticate(email=email, password=attrs["password"])
        if not user or not user.is_active:
            raise serializers.ValidationError("Invalid email or password.")
        attrs["user"] = user
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(min_length=8, write_only=True)


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    token = serializers.CharField()
    password = serializers.CharField(min_length=8, write_only=True)
