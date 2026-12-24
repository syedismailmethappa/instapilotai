from django.urls import path
from .views import InstagramWebhookView

urlpatterns = [
    path("instagram/", InstagramWebhookView.as_view(), name="webhooks-instagram"),
    path("instagram", InstagramWebhookView.as_view(), name="webhooks-instagram-noslash"),
]
