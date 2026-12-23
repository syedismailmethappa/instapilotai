from django.urls import path
from .views import (
    InstagramAccountDetailView,
    InstagramAccountSyncView,
    InstagramAccountsView,
    InstagramCallbackView,
    InstagramConnectView,
    InstagramStatusView,
)

urlpatterns = [
    path("status/", InstagramStatusView.as_view(), name="ig-status"),
    path("accounts/", InstagramAccountsView.as_view(), name="ig-accounts"),
    path("connect/", InstagramConnectView.as_view(), name="ig-connect"),
    path("callback/", InstagramCallbackView.as_view(), name="ig-callback"),
    path("accounts/<uuid:account_id>/", InstagramAccountDetailView.as_view(), name="ig-account-detail"),
    path("accounts/<uuid:account_id>/sync/", InstagramAccountSyncView.as_view(), name="ig-account-sync"),
    path("accounts/<uuid:account_id>/disconnect/", InstagramAccountDetailView.as_view(), name="ig-disconnect"),
]
