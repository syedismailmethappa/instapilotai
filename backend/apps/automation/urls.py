from django.urls import path
from .views import AutomationLogsView, CommentRepliesView, RuleDetailView, RuleListCreateView, RuleTestView

urlpatterns = [
    path("rules/", RuleListCreateView.as_view(), name="automation-rules"),
    path("rules/<uuid:rule_id>/", RuleDetailView.as_view(), name="automation-rule-detail"),
    path("rules/<uuid:rule_id>/test/", RuleTestView.as_view(), name="automation-rule-test"),
    path("logs/", AutomationLogsView.as_view(), name="automation-logs"),
    path("comments/", CommentRepliesView.as_view(), name="automation-comments"),
]
