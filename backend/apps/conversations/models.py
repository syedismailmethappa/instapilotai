import uuid
from django.db import models


class Conversation(models.Model):
    STATUS_CHOICES = (("open", "Open"), ("resolved", "Resolved"))
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey("organizations.Organization", on_delete=models.CASCADE, related_name="conversations")
    instagram_account = models.ForeignKey("instagram.InstagramAccount", on_delete=models.SET_NULL, null=True, blank=True)
    external_thread_id = models.CharField(max_length=160, db_index=True)
    customer_ig_id = models.CharField(max_length=128)
    customer_username = models.CharField(max_length=128, blank=True)
    customer_name = models.CharField(max_length=255, blank=True)
    customer_avatar_url = models.URLField(blank=True)
    last_message_preview = models.TextField(blank=True)
    last_message_at = models.DateTimeField(null=True, blank=True)
    unread_count = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default="open")
    ai_takeover_paused = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "conversations"
        ordering = ["-last_message_at", "-created_at"]


class Message(models.Model):
    SENDER_CHOICES = (("customer", "Customer"), ("agent", "Agent"), ("ai", "AI"))
    DIRECTION_CHOICES = (("incoming", "Incoming"), ("outgoing", "Outgoing"))
    SUGGESTION_CHOICES = (("", "None"), ("pending", "Pending"), ("approved", "Approved"))

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="messages")
    external_message_id = models.CharField(max_length=160, blank=True)
    sender_type = models.CharField(max_length=16, choices=SENDER_CHOICES)
    direction = models.CharField(max_length=16, choices=DIRECTION_CHOICES, default="outgoing")
    body = models.TextField()
    ai_suggestion_status = models.CharField(max_length=16, choices=SUGGESTION_CHOICES, default="", blank=True)
    delivery_status = models.CharField(max_length=24, default="stored")
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "messages"
        ordering = ["sent_at"]
