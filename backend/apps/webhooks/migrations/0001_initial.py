import uuid
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = []
    operations = [
        migrations.CreateModel(
            name="WebhookEvent",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("event_id", models.CharField(db_index=True, max_length=160, unique=True)),
                ("source", models.CharField(default="instagram", max_length=40)),
                ("payload", models.JSONField()),
                ("processed", models.BooleanField(default=False)),
                ("received_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={"db_table": "webhook_events", "ordering": ["-received_at"]},
        ),
    ]
