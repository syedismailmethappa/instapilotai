import uuid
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
    username = models.CharField(max_length=128)
    name = models.CharField(max_length=255, blank=True)
    profile_picture_url = models.URLField(blank=True)
    account_type = models.CharField(max_length=64, blank=True)
    followers_count = models.PositiveIntegerField(default=0)
    encrypted_access_token = models.TextField()
    token_expires_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default="connected")
    last_synced_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "instagram_accounts"
        unique_together = ("organization", "ig_user_id")
