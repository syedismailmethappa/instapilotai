# InstaPilot AI — Render Production Deployment Guide

This guide deploys **InstaPilot AI** using strictly:

- **Backend:** Django + DRF + Simple JWT (`backend/`, project module `config`, WSGI `config.wsgi:application`)
- **Database:** Render Managed PostgreSQL (`DATABASE_URL` with SSL)
- **Frontend:** React + Vite + TypeScript Static Site (repository root `.`, output `dist`)

> **Important repo structure note:** The React frontend lives at the **repository root (`.`)**, not in a `/frontend/` subfolder. Do not set the Static Site Root Directory to `frontend`.

---

## 1. Option A — Deploy via Render Blueprint (`render.yaml`) — Free Tier

1. Push the repository (including the updated `render.yaml`) to GitHub or GitLab.
2. In Render Dashboard, open your existing Blueprint (`InstaPilot AI`) and click **Manual Sync** *(do NOT create a second Blueprint or it will try to duplicate services)*. If deploying fresh, click **New +** → **Blueprint**, connect the repo/branch, and review the 3 resources.
3. Render syncs in strict one-way dependency order with **no circular references** (all free tier):
   1. `instapilot-db` (Render PostgreSQL, **`free`** plan, Singapore — **expires 30 days after creation**)
   2. `instapilot-api` (Python `3.12.8` Web Service, **`free`** plan, `rootDir: backend`, receives `DATABASE_URL` from `instapilot-db`)
   3. `instapilot-web` (Static Site, **always free**, repo root, `npm install --no-audit --no-fund && npm run build`, publishes `./dist`, receives `VITE_API_ORIGIN` from `instapilot-api`)
4. Enter values for any `sync: false` environment variables listed in Section 3 below (existing values saved in Render are preserved).
5. After `instapilot-web` and `instapilot-api` finish deploying, set on **`instapilot-api`**:
   - `FRONTEND_URL` = `https://<YOUR-WEB-DOMAIN>` *(no trailing slash)*
   - `CORS_ALLOWED_ORIGINS` = `https://<YOUR-WEB-DOMAIN>` *(comma-separate if adding a custom domain)*
   - `CSRF_TRUSTED_ORIGINS` = `https://<YOUR-WEB-DOMAIN>` *(comma-separate if adding a custom domain)*
   - `INSTAGRAM_REDIRECT_URI` = `https://<YOUR-API-DOMAIN>/api/v1/instagram/callback/`
   - `DJANGO_ALLOWED_HOSTS` = *(optional — leave blank to rely on Render's automatic `RENDER_EXTERNAL_HOSTNAME`, or enter custom API domains separated by commas)*
6. Click **Save Changes** (Render triggers a redeploy of `instapilot-api`).

> **Note if Blueprint asks for a card:** Free-tier services do not require payment, and this `render.yaml` uses zero paid instance types, zero disks, and zero paid-only `preDeployCommand` hooks. If Render's Blueprint flow still prompts for card verification as an anti-abuse check, use **Option B (Manual Dashboard Setup)** below.

---

## 2. Option B — Manual Render Dashboard Setup (Free Tier)

### PostgreSQL Database (`instapilot-db`)
1. **New +** → **PostgreSQL**
2. **Name:** `instapilot-db`
3. **Database:** `instapilot`
4. **User:** `instapilot`
5. **Region:** `Singapore` *(must match `instapilot-api` so the Internal Database URL works)*
6. **Instance Type:** **Free** (`$0/mo`, 1 GB storage, 256 MB RAM, 1 free database per workspace)
7. Copy the **Internal Database URL** for `DATABASE_URL` on the backend service.

### Django Backend (`instapilot-api` — Web Service)
- **Runtime:** Python 3
- **Root Directory:** `backend`
- **Region:** `Singapore` *(same as `instapilot-db`)*
- **Instance Type:** **Free** (`$0/mo`, 512 MB RAM, 0.1 CPU)
- **Build Command:** *(runs migrations during build because `preDeployCommand` is paid-only on Render)*
  ```bash
  pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate --noinput && python manage.py seed_plans
  ```
- **Pre-Deploy Command:** *(leave empty — paid plans only)*
- **Start Command:** *(tuned for 512 MB free RAM)*
  ```bash
  gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 120
  ```
- **Health Check Path:** `/api/health/`

### React Frontend (`instapilot-web` — Static Site)
- **Root Directory:** *(leave blank or `.`)*
- **Instance Type:** Static Site (**Always Free**, no `plan` selection)
- **Build Command:**
  ```bash
  npm ci && npm run build
  ```
- **Publish Directory:** `dist`
- **Redirects/Rewrites:** Add rule `Rewrite`: Source `/*` → Destination `/index.html`

---

## Free-Tier Limitations & Possible Charges

- **Free PostgreSQL (`instapilot-db`):**
  - Expires **30 days after creation** (becomes inaccessible; **14-day grace period** to upgrade before permanent deletion).
  - Limited to **1 GB SSD**, **256 MB RAM**, **1 free database per workspace**, and **no automated backups or PITR**.
  - Keeping it past 30 days requires upgrading to a paid Postgres plan (or backing up with `pg_dump` and recreating a new free database / moving to an external free Postgres host like Neon or Supabase).
- **Free Web Service (`instapilot-api`):**
  - Spins down after **15 minutes of inactivity**; the first request after sleep takes ~30–50 seconds to wake (can delay Instagram webhooks or first login).
  - **750 free instance hours/month** workspace-wide and **512 MB RAM** (no persistent disk).
  - `preDeployCommand` is unavailable on the free plan, so migrations run in `buildCommand` instead.
- **Static Site (`instapilot-web`):** Always free within Render's free outbound bandwidth allowance.
- **Potential External / Overage Costs:** Exceeding Render's free bandwidth/build limits suspends free services (if no card is on file) or bills overages (if a card is added). Google Gemini API usage beyond its free tier is billed by Google separately. Meta/Instagram Graph API is free to use.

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
| `META_APP_ID` | For IG | `1543255497616673` |
| `META_APP_SECRET` | For IG | Meta App Secret (`sync: false`, never commit) |
| `META_LOGIN_CONFIG_ID` | For IG | `2119547082011377` (Facebook Login for Business Unified Login config ID) |
| `INSTAGRAM_REDIRECT_URI` | For IG | `https://instapilot-api.onrender.com/api/v1/instagram/callback/` |
| `INSTAGRAM_WEBHOOK_VERIFY_TOKEN` | For IG | Random string matching Meta Webhook settings |
| `INSTAGRAM_GRAPH_API_VERSION` | Yes | `v22.0` |
| `GOOGLE_GMAIL_CLIENT_ID` | For Email | Google Cloud OAuth Client ID (Gmail API enabled) |
| `GOOGLE_GMAIL_CLIENT_SECRET` | For Email | Google Cloud OAuth Client Secret |
| `GOOGLE_GMAIL_REFRESH_TOKEN` | For Email | OAuth refresh token with `gmail.send` scope |
| `DEFAULT_FROM_EMAIL` | For Email | Sender address authorized for Gmail API |

> **Security:** Never place any backend variable above into the React static site or prefix it with `VITE_`.

### Frontend (`instapilot-web`)

| Variable | Required | Value / Notes |
| --- | --- | --- |
| `VITE_API_ORIGIN` | Yes | `https://instapilot-api.onrender.com` (NO trailing slash, NO `/api/v1`) |

---

## 4. Meta Unified Login (Facebook Login for Business) Dashboard Setup

Before real Instagram connections and webhooks work in production, complete these steps in the [Meta Developer Dashboard](https://developers.facebook.com/):

1. Open your Meta App (`1543255497616673`) and confirm **Facebook Login for Business** uses Unified Login Configuration ID `2119547082011377`.
2. Add the Valid OAuth Redirect URI in **Facebook Login for Business → Settings**:
   ```text
   https://instapilot-api.onrender.com/api/v1/instagram/callback/
   ```
   This must match `INSTAGRAM_REDIRECT_URI` exactly.
3. Configure **Webhooks** (product `Instagram`):
   - Callback URL: `https://instapilot-api.onrender.com/api/v1/webhooks/instagram/`
   - Verify Token: exact value of `INSTAGRAM_WEBHOOK_VERIFY_TOKEN`
   - Subscribe to `messages` and `comments`.
4. Copy **App Secret** into `META_APP_SECRET` in Render (`instapilot-api` Environment tab).
5. In Development mode, add test Instagram Business/Creator accounts under **Roles / Testers** and link them inside your Meta Business Portfolio so `/me/assigned_instagram_accounts` returns them.
6. Before public launch, complete **Meta App Review** for your Unified Login permissions (`instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`, `pages_show_list`).
7. Note: System User access tokens are stored Fernet-encrypted in PostgreSQL using `FIELD_ENCRYPTION_KEY`. Do not rotate `FIELD_ENCRYPTION_KEY` without reconnecting accounts.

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
