from django.urls import path
from .views import NotificationListView, NotificationReadAllView, NotificationReadView

urlpatterns = [
    path("", NotificationListView.as_view(), name="notifications-list"),
    path("<uuid:notification_id>/read/", NotificationReadView.as_view(), name="notifications-read"),
    path("read-all/", NotificationReadAllView.as_view(), name="notifications-read-all"),
]
