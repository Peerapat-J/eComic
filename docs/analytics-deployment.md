# eComic Visual Analytics deployment

Visual Analytics is disabled by default. The public reader continues to work
without analytics if the ingestion function is unavailable.

## 1. Apply database migrations

Run the migrations in timestamp order. The new analytics migrations are:

1. `20260720100000_add_secure_analytics_ingestion.sql`
2. `20260720110000_add_analytics_reporting.sql`

Run `supabase/tests/analytics_ingestion.sql` and
`supabase/tests/analytics_reporting.sql` against a non-production database
before applying them to production.

## 2. Deploy the Edge Function

Deploy `supabase/functions/analytics-ingest`. The endpoint intentionally has
JWT verification disabled because the public reader is anonymous; the function
validates its signed session token, origin, request size, event schema, rate
limit, and service-role RPC instead.

Configure these server-only secrets (never put them in Vite environment files):

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ANALYTICS_SESSION_SIGNING_SECRET` — at least 32 random bytes
- `ANALYTICS_IP_HASH_SECRET` — different secret, at least 32 random bytes
- `ANALYTICS_ALLOWED_ORIGINS` — comma-separated production and local origins

Example allowed origins:

```text
https://comic.example.org,http://127.0.0.1:5173,http://192.168.1.20:5173
```

Do not include a wildcard origin in production.

## 3. Enable the client

Set these values in the deployment environment:

```text
VITE_ANALYTICS_ENABLED=true
VITE_ANALYTICS_ENDPOINT=https://<project-ref>.supabase.co/functions/v1/analytics-ingest
```

When `VITE_ANALYTICS_ENDPOINT` is omitted the app derives the standard function
URL from `VITE_SUPABASE_URL`.

## 4. Retention schedule

Schedule `public.purge_expired_analytics()` daily with a service-role database
job. It performs all of the following:

- clears raw IP addresses after 30 days;
- refreshes daily and fiscal-year rollups;
- deletes session/event detail older than 5 years;
- removes expired rate-limit rows.

Daily/fiscal rollups intentionally remain after detail retention so long-term
project trends are still available.

## 5. Permission and audit checks

- `report_viewer` can view reports and masked IP only.
- `super_admin` has `view_sensitive_analytics` and can reveal an unexpired raw
  IP. Every reveal creates an `audit_logs` row.
- CSV, XLSX, PDF, and PNG exports call `log_analytics_export` and create an
  audit row containing the format and active filters.

Before production, manually verify `/privacy` and link the notice from any
external project landing page that sends readers to eComic.
