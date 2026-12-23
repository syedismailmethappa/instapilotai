import uuid
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = [("organizations", "0001_initial")]
    operations = [
        migrations.CreateModel(
            name="AISettings",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("model", models.CharField(default="gemini-2.5-flash", max_length=64)),
                ("automation_mode", models.CharField(choices=[("suggest", "Suggest Mode (Manual Approval)"), ("auto", "Auto Mode (Automatic Replies)"), ("off", "Off")], default="suggest", max_length=16)),
                ("auto_mode_confirmed_at", models.DateTimeField(blank=True, null=True)),
                ("business_name", models.CharField(blank=True, max_length=255)),
                ("business_description", models.TextField(blank=True)),
                ("tone", models.CharField(default="friendly", max_length=40)),
                ("reply_length", models.CharField(default="medium", max_length=24)),
                ("language", models.CharField(default="English", max_length=64)),
                ("system_prompt", models.TextField(blank=True)),
                ("custom_instructions", models.TextField(blank=True)),
                ("restricted_topics", models.TextField(blank=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("organization", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="ai_settings", to="organizations.organization")),
            ],
            options={"db_table": "ai_settings"},
        ),
        migrations.CreateModel(
            name="AIUsageLog",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("model", models.CharField(max_length=64)),
                ("operation", models.CharField(default="suggest", max_length=32)),
                ("input_tokens", models.PositiveIntegerField(default=0)),
                ("output_tokens", models.PositiveIntegerField(default=0)),
                ("latency_ms", models.PositiveIntegerField(default=0)),
                ("status", models.CharField(default="success", max_length=24)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="ai_usage_logs", to="organizations.organization")),
            ],
            options={"db_table": "ai_usage_logs", "ordering": ["-created_at"]},
        ),
    ]
