from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.common.permissions import IsOrgMember, get_active_org_id, get_membership
from .models import KnowledgeSource

ALLOWED_EXTENSIONS = (".txt", ".md", ".csv", ".json")


class KnowledgeSourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = KnowledgeSource
        fields = ["id", "title", "category", "content", "source_type", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class KnowledgeListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def get(self, request):
        org_id = get_active_org_id(request)
        search = (request.query_params.get("search") or request.query_params.get("q") or "").strip()
        qs = KnowledgeSource.objects.filter(organization_id=org_id)
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(content__icontains=search))
        return Response({"results": KnowledgeSourceSerializer(qs, many=True).data})

    def post(self, request):
        membership = get_membership(request)
        serializer = KnowledgeSourceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = serializer.save(organization=membership.organization)
        return Response(KnowledgeSourceSerializer(item).data, status=status.HTTP_201_CREATED)


class KnowledgeUploadView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def post(self, request):
        membership = get_membership(request)
        uploaded = request.FILES.get("file")
        if not uploaded:
            return Response({"detail": "A text file is required."}, status=status.HTTP_400_BAD_REQUEST)
        filename = (uploaded.name or "").lower()
        if not filename.endswith(ALLOWED_EXTENSIONS):
            return Response({"detail": "Only .txt, .md, .csv, and .json files are supported."}, status=status.HTTP_400_BAD_REQUEST)
        if uploaded.size > 2 * 1024 * 1024:
            return Response({"detail": "File must be 2 MB or smaller."}, status=status.HTTP_400_BAD_REQUEST)
        content = uploaded.read().decode("utf-8", errors="ignore").strip()
        title = (request.data.get("title") or uploaded.name).strip()
        item = KnowledgeSource.objects.create(
            organization=membership.organization,
            title=title[:255],
            category="document",
            source_type="upload",
            content=content,
        )
        return Response(KnowledgeSourceSerializer(item).data, status=status.HTTP_201_CREATED)


class KnowledgeDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOrgMember]

    def delete(self, request, source_id):
        org_id = get_active_org_id(request)
        deleted, _ = KnowledgeSource.objects.filter(id=source_id, organization_id=org_id).delete()
        if not deleted:
            return Response({"detail": "Knowledge source not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)
