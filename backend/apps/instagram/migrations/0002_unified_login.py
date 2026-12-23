import uuid
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("instagram", "0001_initial"),
        ("organizations", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="instagramaccount",
            name="auth_provider",
            field=models.CharField(default="meta_unified", max_length=32),
        ),
        migrations.AddField(
            model_name="instagramaccount",
            name="client_business_id",
            field=models.CharField(blank=True, db_index=True, max_length=128),
        ),
        migrations.AddField(
            model_name="instagramaccount",
            name="webhook_subscribed",
            field=models.BooleanField(default=False),
        ),
        migrations.CreateModel(
            name="InstagramOAuthState",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("state_hash", models.CharField(db_index=True, max_length=64, unique=True)),
                ("expires_at", models.DateTimeField()),
                ("consumed_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="ig_oauth_states", to="organizations.organization")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="ig_oauth_states", to=settings.AUTH_USER_MODEL)),
            ],
            options={"db_table": "instagram_oauth_states"},
        ),
        migrations.CreateModel(
            name="InstagramPendingSelection",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("client_business_id", models.CharField(blank=True, max_length=128)),
                ("encrypted_access_token", models.TextField()),
                ("token_expires_at", models.DateTimeField(blank=True, null=True)),
                ("accounts_json", models.JSONField(default=list)),
                ("expires_at", models.DateTimeField()),
                ("consumed_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="ig_pending_selections", to="organizations.organization")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="ig_pending_selections", to=settings.AUTH_USER_MODEL)),
            ],
            options={"db_table": "instagram_pending_selections"},
        ),
    ]
