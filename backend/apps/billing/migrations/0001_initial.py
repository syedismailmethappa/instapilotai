import uuid
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = [("organizations", "0001_initial")]
    operations = [
        migrations.CreateModel(
            name="Plan",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("slug", models.SlugField(unique=True)),
                ("name", models.CharField(max_length=120)),
                ("description", models.TextField(blank=True)),
                ("amount_subunit", models.PositiveIntegerField(default=0)),
                ("currency", models.CharField(default="INR", max_length=8)),
                ("interval", models.CharField(default="month", max_length=16)),
                ("max_instagram_accounts", models.PositiveIntegerField(default=1)),
                ("monthly_ai_replies", models.PositiveIntegerField(default=1000)),
                ("max_team_members", models.PositiveIntegerField(default=2)),
                ("max_knowledge_docs", models.PositiveIntegerField(default=20)),
                ("features", models.JSONField(blank=True, default=list)),
                ("is_active", models.BooleanField(default=True)),
            ],
            options={"db_table": "plans"},
        ),
        migrations.CreateModel(
            name="Invoice",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("invoice_number", models.CharField(max_length=64, unique=True)),
                ("amount_subunit", models.PositiveIntegerField()),
                ("currency", models.CharField(default="INR", max_length=8)),
                ("status", models.CharField(default="paid", max_length=32)),
                ("issued_at", models.DateTimeField(auto_now_add=True)),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="invoices", to="organizations.organization")),
            ],
            options={"db_table": "invoices", "ordering": ["-issued_at"]},
        ),
        migrations.CreateModel(
            name="Payment",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("provider_payment_id", models.CharField(max_length=128, unique=True)),
                ("amount_subunit", models.PositiveIntegerField()),
                ("currency", models.CharField(default="INR", max_length=8)),
                ("status", models.CharField(max_length=32)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="payments", to="organizations.organization")),
            ],
            options={"db_table": "payments", "ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="Subscription",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("status", models.CharField(choices=[("trialing", "Trialing"), ("active", "Active"), ("past_due", "Past Due"), ("canceled", "Canceled")], default="trialing", max_length=24)),
                ("provider", models.CharField(default="free", max_length=32)),
                ("provider_subscription_id", models.CharField(blank=True, max_length=128)),
                ("trial_started_at", models.DateTimeField(blank=True, null=True)),
                ("trial_ends_at", models.DateTimeField(blank=True, null=True)),
                ("current_period_end", models.DateTimeField(blank=True, null=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("organization", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="subscription", to="organizations.organization")),
                ("plan", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to="billing.plan")),
            ],
            options={"db_table": "subscriptions"},
        ),
    ]
