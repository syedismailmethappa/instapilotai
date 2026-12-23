from django.urls import path
from .views import CurrentOrganizationView, InviteMemberView, RemoveTeamEntryView, TeamListView

urlpatterns = [
    path("current/", CurrentOrganizationView.as_view(), name="org-current"),
    path("team/", TeamListView.as_view(), name="org-team"),
    path("team/invite/", InviteMemberView.as_view(), name="org-team-invite"),
    path("team/<uuid:entry_id>/", RemoveTeamEntryView.as_view(), name="org-team-remove"),
    path("members/", TeamListView.as_view(), name="org-members"),
    path("invitations/", InviteMemberView.as_view(), name="org-invite"),
    path("members/<uuid:entry_id>/", RemoveTeamEntryView.as_view(), name="org-member-remove"),
]
