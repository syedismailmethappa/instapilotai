from django.urls import path
from .views import (
    ConversationApproveSuggestionView,
    ConversationDetailView,
    ConversationListView,
    ConversationMarkReadView,
    ConversationMessagesView,
    ConversationSuggestView,
    ConversationTakeoverView,
)

urlpatterns = [
    path("", ConversationListView.as_view(), name="conversations-list"),
    path("<uuid:conversation_id>/", ConversationDetailView.as_view(), name="conversations-detail"),
    path("<uuid:conversation_id>/messages/", ConversationMessagesView.as_view(), name="conversations-messages"),
    path("<uuid:conversation_id>/suggest/", ConversationSuggestView.as_view(), name="conversations-suggest"),
    path("<uuid:conversation_id>/suggestions/<uuid:message_id>/approve/", ConversationApproveSuggestionView.as_view(), name="conversations-approve"),
    path("<uuid:conversation_id>/takeover/", ConversationTakeoverView.as_view(), name="conversations-takeover"),
    path("<uuid:conversation_id>/mark-read/", ConversationMarkReadView.as_view(), name="conversations-mark-read"),
]
