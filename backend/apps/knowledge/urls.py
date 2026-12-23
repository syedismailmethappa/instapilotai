from django.urls import path
from .views import KnowledgeDetailView, KnowledgeListCreateView, KnowledgeUploadView

urlpatterns = [
    path("", KnowledgeListCreateView.as_view(), name="knowledge-list-create"),
    path("upload/", KnowledgeUploadView.as_view(), name="knowledge-upload"),
    path("<uuid:source_id>/", KnowledgeDetailView.as_view(), name="knowledge-detail"),
]
