# Authentication setup

Install dependencies from backend/requirements.txt and run npm install as usual. Copy .env.example to .env and configure it locally. Keep .env, the SQLite databases and the development mail folder private.

## Database migration

Back up the existing SQLite database with SQLite's backup operation. Then run the additive, idempotent migration from the project root. Startup also runs this migration.

```powershell
.venv\Scripts\python -c "from backend.database.db import init_db; init_db()"
```

The existing database retains its legacy application records and stores the new account directory. On first use, each verified account gets a seeded SQLite database under data/accounts named by its account ID. All account application requests use that database. Legacy records remain unassigned. Moving specific legacy records into an account requires confirming their owner and explicitly copying the corresponding record set.

## Email

Set SMTP_HOST, SMTP_PORT, SMTP_FROM_EMAIL and any SMTP_USERNAME and SMTP_PASSWORD your mail server requires. STARTTLS is enabled by default. For a local SMTP catcher listening on port 1025, set SMTP_PORT=1025 and SMTP_STARTTLS=0. With no SMTP host on HTTP development, the backend writes verification and reset emails to data/dev-mail. Open the .eml file for the account and follow its link. The links contain one-use credentials.

## Google Cloud Console

1. Select a Google Cloud project and open Google Auth Platform. Configure branding, audience and any required test users.
2. Under Clients create an OAuth client for a Web application.
3. Add the exact backend callback URL to Authorized redirect URIs. For local development use http://127.0.0.1:8000/api/v1/auth/google/callback.
4. Put the client ID and secret in the backend .env as GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Set GOOGLE_REDIRECT_URI to the same callback URL.
5. Restart the backend. An existing email/password user signs in first and uses Link Google account in Security to associate the Google identity.

[Google OpenID Connect documentation](https://developers.google.com/identity/openid-connect/openid-connect)

## Deployment

Set HTTPS FRONTEND_URL and BACKEND_URL on the same site, and set NEXT_PUBLIC_API_BASE at frontend build time. Keep the reverse proxy configured for WebSocket upgrades. Secure cookies follow HTTPS FRONTEND_URL and unsafe API requests require an allowed Origin. Back up the account directory together with all per-account databases. The current rate limiter is per process, so a multi-worker deployment needs shared rate limiting at its gateway. Use explicit SMTP credentials in production and verify delivery before enabling public registration.

The app uses the cookie boundary for REST and WebSockets. Legacy unauthenticated API clients and desktop pairing flows require an account session and compatible Origin handling. The profile API defaults to the free plan and supports stored per-account subscription status. Billing integration requires a provider.

## Verification

Run the isolated account suite with `.venv/Scripts/python -m pytest backend/tests/test_accounts.py`. With both local servers running and the file mail catcher enabled, run `.venv/Scripts/python scripts/check_accounts_browser.py` in Edge. The browser check registers a disposable test email under example.com.

Google sign-in and SMTP delivery need configured providers for live verification. Local verification and password reset use the file mail catcher. Older voice and interview harnesses that connect anonymously need account cookies and an allowed Origin before exercising protected endpoints.
