# Metha AI — Development Plan

## Execution status

- [x] Phase 1 — Project architecture and repository setup
- [ ] Phase 2 — React + Django foundations
- [x] Phase 3 — PostgreSQL, Redis, Celery, Docker configuration
- [ ] Phase 4 — Authentication
- [ ] Phase 5 — Multi-tenant organizations and RBAC
- [ ] Phase 6 — 30-day trial and subscription schema
- [ ] Phase 7 — Pricing, billing, Razorpay
- [ ] Phase 8 — Meta Instagram OAuth
- [ ] Phase 9 — Instagram webhooks
- [ ] Phase 10 — Conversations and inbox
- [ ] Phase 11 — Claude AI
- [ ] Phase 12 — Send policy and safety
- [ ] Phase 13 — Automation engine
- [ ] Phase 14 — Knowledge base
- [ ] Phase 15 — Usage tracking
- [ ] Phase 16 — Analytics dashboard
- [ ] Phase 17 — Platform admin
- [ ] Phase 18 — Notifications
- [ ] Phase 19 — Security hardening and testing
- [ ] Phase 20 — Production deployment

Work proceeds phase by phase. Each phase produces real code, tests, and an update to `IMPLEMENTATION_STATUS.md`.

## Architecture decisions (defaults)

| Topic | Choice | Rationale |
|-------|--------|-----------|
| Tenancy | Shared schema, `organization_id` on every tenant row | Simpler ops than schema-per-tenant; isolation enforced in querysets, permissions, tasks, and WebSockets |
| User model | Email-based custom user | Standard SaaS login |
| Auth | JWT access + refresh (Simple JWT), HttpOnly refresh cookie optional later | SPA-friendly; backend always authorizes |
| Trial | One trial per organization; eligibility also keyed by owner email hash | Prevents trivial repeat trials |
| Billing | Provider-agnostic `BillingProvider` interface; Razorpay first | Stripe can be added without rewriting entitlements |
| Instagram | Instagram API **with Instagram Login** (`graph.instagram.com`) | Official messaging path; not Basic Display |
| Tokens | Fernet-encrypted at rest; never returned to React | Required by security spec |
| AI send path | Celery task → policy engine → Meta Send API | Claude never calls Meta |
| Knowledge | PostgreSQL full-text + chunked documents | No extra vector DB in v1; can add later |
| Realtime | Django Channels + Redis channel layer | Inbox live updates |
| API docs | drf-spectacular OpenAPI | `/api/schema/` and `/api/docs/` |

## Phases

1. **Project architecture and repository setup** — this document, folder layout, env template, gitignore.
2. **React + Django foundations** — Vite/TS app, Django project, health checks, first tests.
3. **PostgreSQL, Redis, Celery, Docker configuration** — compose, Dockerfiles, Celery app, channel layers.
4. **Authentication** — register, verify email, login, JWT, password reset, protected routes.
5. **Multi-tenant organizations and RBAC** — orgs, memberships, invitations, tenant isolation tests.
6. **30-day trial and subscription schema** — plans, entitlements, trial timestamps, states.
7. **Pricing, billing, Razorpay** — checkout, signature verification, webhooks, invoices.
8. **Meta Instagram OAuth** — connect professional accounts, encrypted tokens.
9. **Instagram webhooks** — verify, persist events, process messages.
10. **Conversations and inbox** — models, REST, WebSocket, UI.
11. **Claude AI** — official SDK, org settings, context, usage logging.
12. **Send policy and safety** — entitlements, windows, takeover, prompt injection guards.
13. **Automation engine** — OFF / SUGGEST / AUTO, rules, logs.
14. **Knowledge base** — FAQs, documents, extraction, retrieval.
15. **Usage tracking** — period counters, limit enforcement.
16. **Analytics dashboard** — org-scoped metrics and charts.
17. **Platform admin** — staff-only customer, plan, payment, webhook views.
18. **Notifications** — emails via Celery, in-app events.
19. **Security hardening and testing** — rate limits, audit, remaining tests.
20. **Production deployment docs** — Nginx, HTTPS, backups, CI.

## External blockers (not simulated)

- Live Instagram send/receive requires a Meta app, HTTPS webhook URL, professional account, and often App Review / Advanced Access.
- Live Razorpay charges require a Razorpay account and webhook endpoint.
- Live Claude replies require `ANTHROPIC_API_KEY`.

Integrations are implemented against official APIs and covered with signature/unit tests using documented payloads. Live provider verification is explicit in status docs when credentials are absent.
