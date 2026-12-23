from datetime import timedelta
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.audit.services import record_audit
from apps.common.crypto import generate_opaque_token, sha256_hex
from apps.common.permissions import IsOrgAdminOrOwner, IsOrgMember, get_active_org_id, get_membership
from .models import Invitation, Membership
from .serializers import OrganizationSerializer


class CurrentOrganizationView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        membership = get_membership(request)
        data = OrganizationSerializer(membership.organization).data
        data["role"] = membership.role
        return Response(data)

    def patch(self, request):
        membership = get_membership(request)
        if membership.role not in ("owner", "admin"):
            return Response({"detail": "Admin permissions required."}, status=status.HTTP_403_FORBIDDEN)
        serializer = OrganizationSerializer(membership.organization, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        record_audit(membership.organization, request.user, "organization.update", "organization", str(membership.organization_id))
        return Response(serializer.data)


class TeamListView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        members = Membership.objects.filter(organization_id=org_id, is_active=True).select_related("user")
        invitations = Invitation.objects.filter(organization_id=org_id, status="pending")
        combined = []
        for m in members:
            combined.append(
                {
                    "id": str(m.id),
                    "email": m.user.email,
                    "user": {"id": str(m.user_id), "email": m.user.email, "display_name": m.user.full_name},
                    "role": m.role,
                    "is_active": m.is_active,
                    "status": "active",
                    "type": "member",
                }
            )
        for inv in invitations:
            combined.append(
                {
                    "id": str(inv.id),
                    "email": inv.email,
                    "role": inv.role,
                    "is_active": False,
                    "status": "invited",
                    "type": "invitation",
                }
            )
        return Response(combined)


class InviteMemberView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def post(self, request):
        membership = get_membership(request)
        email = (request.data.get("email") or "").strip().lower()
        role = (request.data.get("role") or "agent").strip()
        if not email or role not in ("admin", "agent", "viewer"):
            return Response({"detail": "Valid email and role (admin, agent, viewer) are required."}, status=status.HTTP_400_BAD_REQUEST)
        inv = Invitation.objects.create(
            organization=membership.organization,
            email=email,
            role=role,
            token_hash=sha256_hex(generate_opaque_token(24)),
            invited_by=request.user,
            expires_at=timezone.now() + timedelta(days=7),
        )
        record_audit(membership.organization, request.user, "team.invite", "invitation", str(inv.id), {"email": email, "role": role})
        return Response(
            {"id": str(inv.id), "email": inv.email, "role": inv.role, "status": "invited", "detail": f"Invitation created for {email}."},
            status=status.HTTP_201_CREATED,
        )


class RemoveTeamEntryView(APIView):
    permission_classes = [IsAuthenticated, IsOrgAdminOrOwner]

    def delete(self, request, entry_id):
        membership = get_membership(request)
        target = Membership.objects.filter(id=entry_id, organization=membership.organization).first()
        if target:
            if target.role == "owner":
                return Response({"detail": "Cannot remove the organization owner."}, status=status.HTTP_400_BAD_REQUEST)
            target.is_active = False
            target.save(update_fields=["is_active"])
            record_audit(membership.organization, request.user, "team.remove", "membership", str(target.id))
            return Response(status=status.HTTP_204_NO_CONTENT)
        inv = Invitation.objects.filter(id=entry_id, organization=membership.organization, status="pending").first()
        if inv:
            inv.status = "revoked"
            inv.save(update_fields=["status"])
            record_audit(membership.organization, request.user, "team.invite.revoke", "invitation", str(inv.id))
            return Response(status=status.HTTP_204_NO_CONTENT)
        return Response({"detail": "Team member or invitation not found."}, status=status.HTTP_404_NOT_FOUND)
