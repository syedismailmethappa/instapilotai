from django.urls import path
from .views import AISettingsView, AITestView

urlpatterns = [
    path("settings/", AISettingsView.as_view(), name="ai-settings"),
    path("test/", AITestView.as_view(), name="ai-test"),
]
