from django.urls import path
from .views import (
    InstagramAccountDetailView,
    InstagramAccountDiagnosticsView,
    InstagramAccountSyncMessagesView,
    InstagramAccountSyncView,
    InstagramAccountsView,
    InstagramCallbackView,
    InstagramConnectView,
    InstagramSelectionConnectView,
    InstagramSelectionDetailView,
    InstagramStatusView,
)

urlpatterns = [
    path("status/", InstagramStatusView.as_view(), name="ig-status"),
    path("accounts/", InstagramAccountsView.as_view(), name="ig-accounts"),
    path("connect/", InstagramConnectView.as_view(), name="ig-connect"),
    path("callback/", InstagramCallbackView.as_view(), name="ig-callback"),
    path("selections/<uuid:selection_id>/", InstagramSelectionDetailView.as_view(), name="ig-selection-detail"),
    path("selections/<uuid:selection_id>/connect/", InstagramSelectionConnectView.as_view(), name="ig-selection-connect"),
    path("accounts/<uuid:account_id>/", InstagramAccountDetailView.as_view(), name="ig-account-detail"),
    path("accounts/<uuid:account_id>/diagnostics/", InstagramAccountDiagnosticsView.as_view(), name="ig-account-diagnostics"),
    path("accounts/<uuid:account_id>/sync/", InstagramAccountSyncView.as_view(), name="ig-account-sync"),
    path("accounts/<uuid:account_id>/sync-messages/", InstagramAccountSyncMessagesView.as_view(), name="ig-account-sync-messages"),
    path("accounts/<uuid:account_id>/disconnect/", InstagramAccountDetailView.as_view(), name="ig-disconnect"),
]
