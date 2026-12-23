from django.urls import path
from .views import AdminOrganizationsView, AdminOverviewView

urlpatterns = [
    path("overview/", AdminOverviewView.as_view(), name="admin-overview"),
    path("organizations/", AdminOrganizationsView.as_view(), name="admin-organizations"),
]
