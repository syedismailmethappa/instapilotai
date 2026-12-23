import uuid
from django.db import models


class AISettings(models.Model):
    MODE_CHOICES = (
        ("suggest", "Suggest Mode (Manual Approval)"),
        ("auto", "Auto Mode (Automatic Replies)"),
        ("off", "Off"),
    )
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.OneToOneField("organizations.Organization", on_delete=models.CASCADE, related_name="ai_settings")
    model = models.CharField(max_length=64, default="gemini-2.5-flash")
    automation_mode = models.CharField(max_length=16, choices=MODE_CHOICES, default="suggest")
    auto_mode_confirmed_at = models.DateTimeField(null=True, blank=True)
    business_name = models.CharField(max_length=255, blank=True)
    business_description = models.TextField(blank=True)
    tone = models.CharField(max_length=40, default="friendly")
    reply_length = models.CharField(max_length=24, default="medium")
    language = models.CharField(max_length=64, default="English")
    system_prompt = models.TextField(blank=True)
    custom_instructions = models.TextField(blank=True)
    restricted_topics = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "ai_settings"


class AIUsageLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey("organizations.Organization", on_delete=models.CASCADE, related_name="ai_usage_logs")
    model = models.CharField(max_length=64)
    operation = models.CharField(max_length=32, default="suggest")
    input_tokens = models.PositiveIntegerField(default=0)
    output_tokens = models.PositiveIntegerField(default=0)
    latency_ms = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=24, default="success")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "ai_usage_logs"
        ordering = ["-created_at"]
