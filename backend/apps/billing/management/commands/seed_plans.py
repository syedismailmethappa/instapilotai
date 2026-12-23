from django.core.management.base import BaseCommand
from apps.billing.models import Plan


class Command(BaseCommand):
    help = "Seed default MethaPilot AI subscription plans."

    def handle(self, *_args, **_options):
        plans = [
            {
                "slug": "starter",
                "name": "Starter",
                "description": "Ideal for solo creators and small shops automating Instagram DMs.",
                "amount_subunit": 99900,
                "max_instagram_accounts": 1,
                "monthly_ai_replies": 1000,
                "max_team_members": 2,
                "max_knowledge_docs": 20,
                "features": ["1 Instagram account", "1,000 Gemini AI replies/mo", "Suggest Mode & keyword rules"],
            },
            {
                "slug": "growth",
                "name": "Growth",
                "description": "Built for active brands handling high DM and comment volume.",
                "amount_subunit": 299900,
                "max_instagram_accounts": 3,
                "monthly_ai_replies": 5000,
                "max_team_members": 5,
                "max_knowledge_docs": 100,
                "features": ["3 Instagram accounts", "5,000 Gemini AI replies/mo", "Comment + DM automation & analytics"],
            },
            {
                "slug": "scale",
                "name": "Scale",
                "description": "Full automation capacity for agencies and multi-brand teams.",
                "amount_subunit": 699900,
                "max_instagram_accounts": 10,
                "monthly_ai_replies": 20000,
                "max_team_members": 20,
                "max_knowledge_docs": 500,
                "features": ["10 Instagram accounts", "20,000 Gemini AI replies/mo", "Priority support & full audit logs"],
            },
        ]
        for p in plans:
            Plan.objects.update_or_create(slug=p["slug"], defaults=p)
        self.stdout.write(self.style.SUCCESS("Seeded 3 billing plans."))
