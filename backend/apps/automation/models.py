import uuid
from django.db import models


class AutomationRule(models.Model):
    TRIGGER_CHOICES = (
        ("keyword", "DM Keyword"),
        ("dm_incoming", "Any Incoming DM"),
        ("welcome", "Welcome Message"),
        ("comment", "Instagram Comment"),
    )
    MATCH_CHOICES = (("contains", "Contains"), ("exact", "Exact"), ("starts_with", "Starts With"))
    CHANNEL_CHOICES = (
        ("dm", "DM"),
        ("comment_public", "Public Comment Reply"),
        ("comment_private", "Private DM (1 per comment)"),
        ("comment_both", "Public + Private DM"),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey("organizations.Organization", on_delete=models.CASCADE, related_name="automation_rules")
    name = models.CharField(max_length=160)
    trigger_type = models.CharField(max_length=24, choices=TRIGGER_CHOICES, default="keyword")
    match_mode = models.CharField(max_length=20, choices=MATCH_CHOICES, default="contains")
    keyword = models.CharField(max_length=500, blank=True)
    static_response = models.TextField(blank=True)
    use_ai = models.BooleanField(default=True)
    reply_channel = models.CharField(max_length=24, choices=CHANNEL_CHOICES, default="dm")
    priority = models.PositiveIntegerField(default=100)
    is_active = models.BooleanField(default=True)
    execution_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "automation_rules"
        ordering = ["priority", "-created_at"]


class AutomationLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey("organizations.Organization", on_delete=models.CASCADE, related_name="automation_logs")
    rule = models.ForeignKey(AutomationRule, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=100)
    detail = models.TextField(blank=True)
    status = models.CharField(max_length=24, default="succeeded")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "automation_logs"
        ordering = ["-created_at"]


class CommentReply(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey("organizations.Organization", on_delete=models.CASCADE, related_name="comment_replies")
    # Enforces Meta's single private reply per comment policy at the database level.
    external_comment_id = models.CharField(max_length=160, unique=True)
    commenter_username = models.CharField(max_length=128, blank=True)
    comment_text = models.TextField(blank=True)
    reply_text = models.TextField(blank=True)
    public_reply_sent = models.BooleanField(default=False)
    private_reply_sent = models.BooleanField(default=False)
    status = models.CharField(max_length=24, default="received")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "comment_replies"
        ordering = ["-created_at"]
