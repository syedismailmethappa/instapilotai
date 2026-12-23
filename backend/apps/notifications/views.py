from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.common.permissions import IsOrgMember, get_active_org_id
from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "title", "message", "category", "severity", "action_url", "is_read", "created_at"]


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        items = Notification.objects.filter(organization_id=org_id)[:50]
        unread_count = Notification.objects.filter(organization_id=org_id, is_read=False).count()
        return Response({"results": NotificationSerializer(items, many=True).data, "unread_count": unread_count})


class NotificationReadView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def post(self, request, notification_id):
        org_id = get_active_org_id(request)
        updated = Notification.objects.filter(id=notification_id, organization_id=org_id).update(is_read=True)
        if not updated:
            return Response({"detail": "Notification not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response({"detail": "Marked as read."})


class NotificationReadAllView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def post(self, request):
        org_id = get_active_org_id(request)
        Notification.objects.filter(organization_id=org_id, is_read=False).update(is_read=True)
        return Response({"detail": "All notifications marked as read."})
