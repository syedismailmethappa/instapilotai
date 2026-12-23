import uuid
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = [("organizations", "0001_initial")]
    operations = [
        migrations.CreateModel(
            name="AutomationRule",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("name", models.CharField(max_length=160)),
                ("trigger_type", models.CharField(choices=[("keyword", "DM Keyword"), ("dm_incoming", "Any Incoming DM"), ("welcome", "Welcome Message"), ("comment", "Instagram Comment")], default="keyword", max_length=24)),
                ("match_mode", models.CharField(choices=[("contains", "Contains"), ("exact", "Exact"), ("starts_with", "Starts With")], default="contains", max_length=20)),
                ("keyword", models.CharField(blank=True, max_length=500)),
                ("static_response", models.TextField(blank=True)),
                ("use_ai", models.BooleanField(default=True)),
                ("reply_channel", models.CharField(choices=[("dm", "DM"), ("comment_public", "Public Comment Reply"), ("comment_private", "Private DM (1 per comment)"), ("comment_both", "Public + Private DM")], default="dm", max_length=24)),
                ("priority", models.PositiveIntegerField(default=100)),
                ("is_active", models.BooleanField(default=True)),
                ("execution_count", models.PositiveIntegerField(default=0)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="automation_rules", to="organizations.organization")),
            ],
            options={"db_table": "automation_rules", "ordering": ["priority", "-created_at"]},
        ),
        migrations.CreateModel(
            name="AutomationLog",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("action", models.CharField(max_length=100)),
                ("detail", models.TextField(blank=True)),
                ("status", models.CharField(default="succeeded", max_length=24)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="automation_logs", to="organizations.organization")),
                ("rule", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to="automation.automationrule")),
            ],
            options={"db_table": "automation_logs", "ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="CommentReply",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("external_comment_id", models.CharField(max_length=160, unique=True)),
                ("commenter_username", models.CharField(blank=True, max_length=128)),
                ("comment_text", models.TextField(blank=True)),
                ("reply_text", models.TextField(blank=True)),
                ("public_reply_sent", models.BooleanField(default=False)),
                ("private_reply_sent", models.BooleanField(default=False)),
                ("status", models.CharField(default="received", max_length=24)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="comment_replies", to="organizations.organization")),
            ],
            options={"db_table": "comment_replies", "ordering": ["-created_at"]},
        ),
    ]
