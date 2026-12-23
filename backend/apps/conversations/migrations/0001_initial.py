import uuid
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = [("organizations", "0001_initial"), ("instagram", "0001_initial")]
    operations = [
        migrations.CreateModel(
            name="Conversation",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("external_thread_id", models.CharField(db_index=True, max_length=160)),
                ("customer_ig_id", models.CharField(max_length=128)),
                ("customer_username", models.CharField(blank=True, max_length=128)),
                ("customer_name", models.CharField(blank=True, max_length=255)),
                ("customer_avatar_url", models.URLField(blank=True)),
                ("last_message_preview", models.TextField(blank=True)),
                ("last_message_at", models.DateTimeField(blank=True, null=True)),
                ("unread_count", models.PositiveIntegerField(default=0)),
                ("status", models.CharField(choices=[("open", "Open"), ("resolved", "Resolved")], default="open", max_length=24)),
                ("ai_takeover_paused", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("instagram_account", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to="instagram.instagramaccount")),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="conversations", to="organizations.organization")),
            ],
            options={"db_table": "conversations", "ordering": ["-last_message_at", "-created_at"]},
        ),
        migrations.CreateModel(
            name="Message",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("external_message_id", models.CharField(blank=True, max_length=160)),
                ("sender_type", models.CharField(choices=[("customer", "Customer"), ("agent", "Agent"), ("ai", "AI")], max_length=16)),
                ("direction", models.CharField(choices=[("incoming", "Incoming"), ("outgoing", "Outgoing")], default="outgoing", max_length=16)),
                ("body", models.TextField()),
                ("ai_suggestion_status", models.CharField(blank=True, choices=[("", "None"), ("pending", "Pending"), ("approved", "Approved")], default="", max_length=16)),
                ("delivery_status", models.CharField(default="stored", max_length=24)),
                ("sent_at", models.DateTimeField(auto_now_add=True)),
                ("conversation", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="messages", to="conversations.conversation")),
            ],
            options={"db_table": "messages", "ordering": ["sent_at"]},
        ),
    ]
