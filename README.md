# InstaPilot AI

Production Instagram DM and comment automation SaaS built with a **single** backend architecture:

- **Frontend:** React + Vite + TypeScript + Tailwind CSS (located at repository root `.`, not `/frontend/`)
- **Backend:** Python Django 5.1 + Django REST Framework + Simple JWT (located in `/backend/`, Django project module `config`)
- **Database:** PostgreSQL (`DATABASE_URL` via `dj-database-url` + `psycopg[binary]`)
- **AI:** Google Gemini API (`google-genai`, server-side only)
- **Instagram:** Meta Instagram Graph API v22.0, OAuth 2.0, HMAC-SHA256 webhooks, Fernet token encryption
- **Email:** Google Cloud Console Gmail API (`apps.common.gmail_backend.GmailAPIEmailBackend`, no SMTP)
- **API Docs:** OpenAPI / Swagger via `drf-spectacular` (`/api/schema/`, `/api/docs/`)
- **Hosting:** Render (`render.yaml`)

## Repository Layout

```text
.
├── src/                  # React + Vite + TypeScript frontend
├── package.json          # Frontend scripts & dependencies
├── vite.config.ts        # Vite config (proxies /api to Django locally)
├── .env.example          # Frontend environment template (VITE_API_ORIGIN only)
├── backend/              # Django + DRF backend (only backend)
│   ├── config/           # Django project module (settings/, urls.py, wsgi.py)
│   ├── apps/             # 12 domain apps + common helpers
│   ├── requirements.txt  # Python dependencies
│   ├── manage.py
│   └── .env.example      # Backend environment template
├── render.yaml           # Render Blueprint (Python API + PostgreSQL + Static Web)
└── DEPLOYMENT.md         # Full Render, PostgreSQL, Meta & Gmail API deploy guide
```

## Key Endpoints

- Health check: `/api/health/`
- OpenAPI schema: `/api/schema/`
- Swagger UI: `/api/docs/`
- API base path: `/api/v1/`
- Instagram OAuth callback: `/api/v1/instagram/callback/`
- Instagram webhook: `/api/v1/webhooks/instagram/`

## Local Development (Windows PowerShell)

### 1. Backend (Django + PostgreSQL)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend\.env with your PostgreSQL DATABASE_URL and keys
python manage.py migrate
python manage.py seed_plans
python manage.py runserver 0.0.0.0:8000
```

Run backend tests:

```powershell
pytest
```

### 2. Frontend (React + Vite)

Open a second terminal at the repository root:

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:3000`. Vite proxies `/api` requests to `http://127.0.0.1:8000` when `VITE_API_ORIGIN` is blank.

## Production Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for complete Render Blueprint, manual dashboard, PostgreSQL, Meta Developer Dashboard, Google Gmail API, and verification instructions.