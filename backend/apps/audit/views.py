from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.common.permissions import IsOrgMember, get_active_org_id
from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source="actor.email", read_only=True, default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "action", "resource_type", "resource_id", "metadata", "actor_email", "created_at"]


class AuditLogListView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        logs = AuditLog.objects.filter(organization_id=org_id).select_related("actor")[:100]
        return Response(AuditLogSerializer(logs, many=True).data)
