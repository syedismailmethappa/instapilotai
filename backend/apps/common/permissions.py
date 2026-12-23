from rest_framework.permissions import BasePermission
from apps.organizations.models import Membership


def get_active_org_id(request):
    header_org = request.headers.get("X-Organization-Id") or request.query_params.get("organization_id")
    if header_org:
        exists = Membership.objects.filter(
            user=request.user, organization_id=header_org, is_active=True
        ).exists()
        if exists:
            return header_org
    membership = (
        Membership.objects.filter(user=request.user, is_active=True)
        .select_related("organization")
        .order_by("created_at")
        .first()
    )
    return str(membership.organization_id) if membership else None


def get_membership(request, org_id=None):
    target_org_id = org_id or get_active_org_id(request)
    if not target_org_id:
        return None
    return Membership.objects.filter(
        user=request.user, organization_id=target_org_id, is_active=True
    ).select_related("organization").first()


class IsOrgMember(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and get_active_org_id(request))


class IsOrgAdminOrOwner(BasePermission):
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        membership = get_membership(request)
        return bool(membership and membership.role in ("owner", "admin"))
