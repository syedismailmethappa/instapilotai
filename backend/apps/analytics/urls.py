from django.urls import path
from .views import AnalyticsConversationsView, AnalyticsOverviewView, AnalyticsUsageView

urlpatterns = [
    path("overview/", AnalyticsOverviewView.as_view(), name="analytics-overview"),
    path("usage/", AnalyticsUsageView.as_view(), name="analytics-usage"),
    path("conversations/", AnalyticsConversationsView.as_view(), name="analytics-conversations"),
]
