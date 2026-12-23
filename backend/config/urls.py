from django.contrib import admin
from django.db import connection
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView


def health_view(_request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        return JsonResponse({"status": "ok", "database": "connected", "service": "instapilot-ai"})
    except Exception:
        return JsonResponse({"status": "error", "database": "unavailable"}, status=503)


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_view, name="health"),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/organizations/", include("apps.organizations.urls")),
    path("api/v1/billing/", include("apps.billing.urls")),
    path("api/v1/instagram/", include("apps.instagram.urls")),
    path("api/v1/webhooks/", include("apps.webhooks.urls")),
    path("api/v1/conversations/", include("apps.conversations.urls")),
    path("api/v1/ai/", include("apps.ai.urls")),
    path("api/v1/automation/", include("apps.automation.urls")),
    path("api/v1/knowledge/", include("apps.knowledge.urls")),
    path("api/v1/analytics/", include("apps.analytics.urls")),
    path("api/v1/notifications/", include("apps.notifications.urls")),
    path("api/v1/audit/", include("apps.audit.urls")),
    path("api/v1/admin/", include("apps.analytics.admin_urls")),
]
