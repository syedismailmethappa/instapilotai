import uuid
from django.conf import settings
from django.db import models


class InstagramAccount(models.Model):
    STATUS_CHOICES = (
        ("connected", "Connected"),
        ("expired", "Expired"),
        ("disconnected", "Disconnected"),
    )
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey("organizations.Organization", on_delete=models.CASCADE, related_name="instagram_accounts")
    ig_user_id = models.CharField(max_length=128, db_index=True)
    client_business_id = models.CharField(max_length=128, blank=True, db_index=True)
    username = models.CharField(max_length=128)
    name = models.CharField(max_length=255, blank=True)
    profile_picture_url = models.URLField(max_length=1024, blank=True)
    account_type = models.CharField(max_length=64, blank=True)
    followers_count = models.PositiveIntegerField(default=0)
    encrypted_access_token = models.TextField()
    token_expires_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default="connected")
    webhook_subscribed = models.BooleanField(default=False)
    auth_provider = models.CharField(max_length=32, default="meta_unified")
    last_synced_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "instagram_accounts"
        unique_together = ("organization", "ig_user_id")


class InstagramOAuthState(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    state_hash = models.CharField(max_length=64, unique=True, db_index=True)
    organization = models.ForeignKey("organizations.Organization", on_delete=models.CASCADE, related_name="ig_oauth_states")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="ig_oauth_states")
    expires_at = models.DateTimeField()
    consumed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "instagram_oauth_states"


class InstagramPendingSelection(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey("organizations.Organization", on_delete=models.CASCADE, related_name="ig_pending_selections")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="ig_pending_selections")
    client_business_id = models.CharField(max_length=128, blank=True)
    encrypted_access_token = models.TextField()
    token_expires_at = models.DateTimeField(null=True, blank=True)
    accounts_json = models.JSONField(default=list)
    expires_at = models.DateTimeField()
    consumed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "instagram_pending_selections"
