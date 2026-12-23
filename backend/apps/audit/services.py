from .models import AuditLog


def record_audit(org, actor, action: str, resource_type: str, resource_id: str = "", metadata: dict | None = None):
    if not org:
        return None
    return AuditLog.objects.create(
        organization=org,
        actor=actor,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        metadata=metadata or {},
    )
