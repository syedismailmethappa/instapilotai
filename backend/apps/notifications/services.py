from .models import Notification


def create_notification(org, title: str, message: str, user=None, category: str = "system", severity: str = "info", action_url: str = ""):
    return Notification.objects.create(
        organization=org,
        user=user,
        title=title,
        message=message,
        category=category,
        severity=severity,
        action_url=action_url,
    )
