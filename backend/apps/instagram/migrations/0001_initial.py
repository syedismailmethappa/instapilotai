import uuid
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = [("organizations", "0001_initial")]
    operations = [
        migrations.CreateModel(
            name="InstagramAccount",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("ig_user_id", models.CharField(db_index=True, max_length=128)),
                ("username", models.CharField(max_length=128)),
                ("name", models.CharField(blank=True, max_length=255)),
                ("profile_picture_url", models.URLField(blank=True)),
                ("account_type", models.CharField(blank=True, max_length=64)),
                ("followers_count", models.PositiveIntegerField(default=0)),
                ("encrypted_access_token", models.TextField()),
                ("token_expires_at", models.DateTimeField(blank=True, null=True)),
                ("status", models.CharField(choices=[("connected", "Connected"), ("expired", "Expired"), ("disconnected", "Disconnected")], default="connected", max_length=24)),
                ("last_synced_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="instagram_accounts", to="organizations.organization")),
            ],
            options={"db_table": "instagram_accounts", "unique_together": {("organization", "ig_user_id")}},
        ),
    ]
