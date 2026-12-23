from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.common.permissions import IsOrgAdminOrOwner, IsOrgMember, get_active_org_id, get_membership
from .models import Invoice, Payment, Plan, Subscription


class PlanSerializer(serializers.ModelSerializer):
    code = serializers.CharField(source="slug", read_only=True)
    max_accounts = serializers.IntegerField(source="max_instagram_accounts", read_only=True)
    max_ai_replies = serializers.IntegerField(source="monthly_ai_replies", read_only=True)

    class Meta:
        model = Plan
        fields = [
            "id", "code", "slug", "name", "description", "amount_subunit", "currency",
            "interval", "max_accounts", "max_ai_replies", "max_team_members", "max_knowledge_docs", "features",
        ]


class PlanListView(APIView):
    permission_classes = [AllowAny]

    def get(self, _request):
        plans = Plan.objects.filter(is_active=True).order_by("amount_subunit")
        return Response(PlanSerializer(plans, many=True).data)


class SubscriptionView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        sub = Subscription.objects.filter(organization_id=org_id).select_related("plan").first()
        if not sub:
            return Response({"status": "active", "plan_name": "Free Workspace"})
        days_left = 0
        if sub.trial_ends_at and sub.trial_ends_at > timezone.now():
            days_left = (sub.trial_ends_at - timezone.now()).days
        return Response(
            {
                "id": str(sub.id),
                "status": sub.status,
                "plan_name": sub.plan.name if sub.plan else "Free Workspace",
                "plan_slug": sub.plan.slug if sub.plan else None,
                "trial_ends_at": sub.trial_ends_at,
                "trial_days_remaining": days_left,
            }
        )


class CancelSubscriptionView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def post(self, request):
        membership = get_membership(request)
        sub = Subscription.objects.filter(organization=membership.organization).first()
        if not sub:
            return Response({"detail": "No active subscription found."}, status=status.HTTP_404_NOT_FOUND)
        sub.status = "canceled"
        sub.save(update_fields=["status", "updated_at"])
        return Response({"status": sub.status, "detail": "Subscription canceled."})


class PaymentListView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        payments = Payment.objects.filter(organization_id=org_id).values(
            "id", "provider_payment_id", "amount_subunit", "currency", "status", "created_at"
        )
        return Response(list(payments))


class InvoiceListView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        invoices = Invoice.objects.filter(organization_id=org_id).values(
            "id", "invoice_number", "amount_subunit", "currency", "status", "issued_at"
        )
        return Response(list(invoices))
