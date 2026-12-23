import uuid
from django.db import models


class KnowledgeSource(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey("organizations.Organization", on_delete=models.CASCADE, related_name="knowledge_sources")
    title = models.CharField(max_length=255)
    category = models.CharField(max_length=64, default="faq")
    content = models.TextField()
    source_type = models.CharField(max_length=32, default="text")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "knowledge_sources"
        ordering = ["-updated_at"]
