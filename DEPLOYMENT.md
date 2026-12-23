# InstaPilot AI — Render Production Deployment Guide

This guide deploys **InstaPilot AI** using strictly:

- **Backend:** Django + DRF + Simple JWT (`backend/`, project module `config`, WSGI `config.wsgi:application`)
- **Database:** Render Managed PostgreSQL (`DATABASE_URL` with SSL)
- **Frontend:** React + Vite + TypeScript Static Site (repository root `.`, output `dist`)

> **Important repo structure note:** The React frontend lives at the **repository root (`.`)**, not in a `/frontend/` subfolder. Do not set the Static Site Root Directory to `frontend`.

---

## 1. Option A — Deploy via Render Blueprint (`render.yaml`)

1. Push the repository to GitHub (or GitLab).
2. In Render Dashboard, click **New +** → **Blueprint**.
3. Connect the repository and select the branch to deploy.
4. Render reads `render.yaml` and creates:
   - `instapilot-db` (Managed PostgreSQL, Singapore)
   - `instapilot-api` (Python 3.12.8 Web Service, `rootDir: backend`)
   - `instapilot-web` (Static Site, `rootDir: .`, publish dir `dist`)
5. Fill in the prompted `sync: false` environment variables (listed in Section 3 below).
6. Click **Apply**.

After the first deploy completes:
- Copy your live API URL (e.g., `https://instapilot-api-xxxx.onrender.com`).
- Set `INSTAGRAM_REDIRECT_URI` on `instapilot-api` to:
  `https://<YOUR-API-DOMAIN>/api/v1/instagram/callback/`
- Redeploy `instapilot-api` if needed.

---

## 2. Option B — Manual Render Dashboard Setup

### PostgreSQL Database
1. **New +** → **PostgreSQL**
2. Name: `instapilot-db`, Database: `instapilot`, User: `instapilot`, Region: `Singapore`
3. Copy the **Internal Database URL** for the backend service.

### Django Backend (Web Service)
- **Runtime:** Python 3
- **Root Directory:** `backend`
- **Build Command:**
  ```bash
  pip install -r requirements.txt && python manage.py collectstatic --noinput
  ```
- **Pre-Deploy Command** *(if your Render plan supports it)*:
  ```bash
  python manage.py migrate --noinput && python manage.py seed_plans
  ```
  *Fallback if your plan does not support Pre-Deploy Command:* run `python manage.py migrate --noinput && python manage.py seed_plans` in the service **Shell** tab after deploy, or set Start Command to:
  ```bash
  python manage.py migrate --noinput && python manage.py seed_plans && gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --timeout 120
  ```
- **Start Command:**
  ```bash
  gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --timeout 120
  ```
- **Health Check Path:** `/api/health/`

### React Frontend (Static Site)
- **Root Directory:** *(leave blank or `.`)*
- **Build Command:**
  ```bash
  npm ci && npm run build
  ```
- **Publish Directory:** `dist`
- **Redirects/Rewrites:** Add rule `Rewrite`: Source `/*` → Destination `/index.html`

---

## 3. Environment Variables

### Backend (`instapilot-api`)

| Variable | Required | Value / Notes |
| --- | --- | --- |
| `PYTHON_VERSION` | Yes | `3.12.8` |
| `DJANGO_SETTINGS_MODULE` | Yes | `config.settings.production` |
| `DJANGO_DEBUG` | Yes | `false` |
| `DJANGO_SECRET_KEY` | Yes | Auto-generated secure random string |
| `DATABASE_URL` | Yes | Render PostgreSQL Internal Database URL (never SQLite) |
| `DB_SSL_REQUIRE` | Yes | `true` |
| `DJANGO_ALLOWED_HOSTS` | Yes | Your API hostname (e.g. `instapilot-api.onrender.com`); `RENDER_EXTERNAL_HOSTNAME` is also auto-added |
| `FRONTEND_URL` | Yes | `https://<YOUR-FRONTEND>.onrender.com` |
| `CORS_ALLOWED_ORIGINS` | Yes | `https://<YOUR-FRONTEND>.onrender.com` (no trailing slash) |
| `CSRF_TRUSTED_ORIGINS` | Yes | `https://<YOUR-FRONTEND>.onrender.com` (no trailing slash) |
| `SECURE_SSL_REDIRECT` | Yes | `true` (`/api/health/` is exempt to avoid redirect loops) |
| `FIELD_ENCRYPTION_KEY` | Yes | Generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `TRIAL_DAYS` | Optional | `30` |
| `AI_DEFAULT_PROVIDER` | Yes | `gemini` |
| `GEMINI_API_KEY` | Yes | Server-side Google Gemini API key |
| `GEMINI_DEFAULT_MODEL` | Optional | `gemini-2.5-flash` |
| `INSTAGRAM_APP_ID` | For IG | Meta App ID |
| `INSTAGRAM_APP_SECRET` | For IG | Meta App Secret |
| `META_APP_SECRET` | Optional | Webhook HMAC secret override (defaults to `INSTAGRAM_APP_SECRET`) |
| `INSTAGRAM_REDIRECT_URI` | For IG | `https://<YOUR-API>.onrender.com/api/v1/instagram/callback/` |
| `INSTAGRAM_WEBHOOK_VERIFY_TOKEN` | For IG | Random string matching Meta Webhook settings |
| `INSTAGRAM_GRAPH_API_VERSION` | Yes | `v22.0` |
| `INSTAGRAM_OAUTH_SCOPES` | Yes | `instagram_business_basic,instagram_business_manage_messages,instagram_business_manage_comments` |
| `GOOGLE_GMAIL_CLIENT_ID` | For Email | Google Cloud OAuth Client ID (Gmail API enabled) |
| `GOOGLE_GMAIL_CLIENT_SECRET` | For Email | Google Cloud OAuth Client Secret |
| `GOOGLE_GMAIL_REFRESH_TOKEN` | For Email | OAuth refresh token with `gmail.send` scope |
| `DEFAULT_FROM_EMAIL` | For Email | Sender address authorized for Gmail API |

> **Security:** Never place any backend variable above into the React static site or prefix it with `VITE_`.

### Frontend (`instapilot-web`)

| Variable | Required | Value / Notes |
| --- | --- | --- |
| `VITE_API_ORIGIN` | Yes | `https://<YOUR-API>.onrender.com` (NO trailing slash, NO `/api/v1`) |

---

## 4. Meta / Instagram Developer Dashboard Setup

Before real Instagram connections and webhooks work in production, complete these manual steps in the [Meta Developer Dashboard](https://developers.facebook.com/):

1. Create or open your Meta app and add **Instagram** (Instagram API with Instagram Login).
2. Add the OAuth Redirect URI:
   ```text
   https://<YOUR-API>.onrender.com/api/v1/instagram/callback/
   ```
   This must match `INSTAGRAM_REDIRECT_URI` exactly.
3. Configure **Webhooks**:
   - Callback URL: `https://<YOUR-API>.onrender.com/api/v1/webhooks/instagram/`
   - Verify Token: exact value of `INSTAGRAM_WEBHOOK_VERIFY_TOKEN`
   - Subscribe to `messages` and `comments`.
4. Copy **App ID** and **App Secret** into `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` (and `META_APP_SECRET` if separate).
5. In Development mode, add your Instagram Business/Creator test accounts under **Roles / Testers**.
6. Before public launch, complete **Meta App Review** for:
   - `instagram_business_basic`
   - `instagram_business_manage_messages`
   - `instagram_business_manage_comments`
7. Note: Instagram access tokens are stored encrypted in PostgreSQL using `FIELD_ENCRYPTION_KEY`. Do not rotate this key without re-encrypting existing tokens or reconnecting accounts.

---

## 5. Google Cloud Console Gmail API Setup (No SMTP)

1. In Google Cloud Console, enable the **Gmail API**.
2. Configure OAuth consent screen and create an OAuth 2.0 Web Client.
3. Authorize scope `https://www.googleapis.com/auth/gmail.send` and obtain a refresh token for your sender account.
4. Set `GOOGLE_GMAIL_CLIENT_ID`, `GOOGLE_GMAIL_CLIENT_SECRET`, `GOOGLE_GMAIL_REFRESH_TOKEN`, and `DEFAULT_FROM_EMAIL` on `instapilot-api`.

---

## 6. Post-Deployment Verification Checklist

### Backend
- [ ] `GET https://<API>/api/health/` returns `200 OK` with database connectivity OK.
- [ ] `GET https://<API>/api/docs/` loads Swagger UI and `GET https://<API>/api/schema/` returns OpenAPI JSON.
- [ ] Render logs show zero `ImproperlyConfigured` or `DisallowedHost` errors.

### Frontend
- [ ] Opening `https://<WEB>/` loads the landing page with styling intact.
- [ ] Refreshing a nested route (e.g. `/login` or `/app/dashboard`) returns the SPA (no 404).
- [ ] Browser Network tab shows API requests targeting `https://<API>/api/v1/...` with no CORS errors.
- [ ] Register, login, refresh session, and logout work with `HttpOnly; Secure; SameSite=None` refresh cookie.
- [ ] Clicking **API Docs** in the sidebar opens `https://<API>/api/docs/`.

### Database Persistence
- [ ] Create an account, automation rule, or knowledge item; reload the page and confirm it persists.
- [ ] Trigger a manual redeploy of `instapilot-api` and confirm all records remain intact in PostgreSQL.

### Instagram Integration
- [ ] Webhook verification `GET /api/v1/webhooks/instagram/?hub.mode=subscribe&hub.verify_token=<TOKEN>&hub.challenge=123` returns `123`.
- [ ] OAuth connect flow redirects to Meta and returns to `/app/instagram`.
- [ ] Incoming DM or comment webhook persists a conversation/message in PostgreSQL and triggers automation rules/Gemini suggestions.
