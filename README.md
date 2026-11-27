# Astra Beauty Academy & Salon

Next.js 15 serves the website and a same-origin `/api` backend. Supabase provides Auth, PostgREST, Storage and PostgreSQL. Browser code receives no database connection, secret API key, or privileged role credential. Catalog content is empty until Astra configures real offerings.

## Local development

Install with the repository's pinned pnpm lockfile, then run `pnpm dev`. The API requires the local/private settings described in [`.env.example`](.env.example); create your own `.env.local` and never commit it. The separate PostgreSQL suite lives in `supabase/testing` (`node setup-local.mjs`, `node --test --test-concurrency=1 database.test.mjs backend-db.test.mjs`, `node verify.mjs`, then `node stop-local.mjs`). Backend tests run with `pnpm test:backend`. The isolated Supabase Auth/API/Storage stack runs with `node supabase/testing/run-local-supabase-verification.mjs` when Docker Desktop is accessible. That runner copies migrations to a disposable loopback project and cleans up only its own stack. It does not replace managed Supabase verification.

## Configuration

| Variable | Where | Purpose |
| --- | --- | --- |
| `APP_URL` | server | Canonical HTTPS website origin for mutation origin checks and cookies; defaults to `http://localhost:3000` only in development. |
| `SUPABASE_URL` | server | Supabase project API origin. |
| `SUPABASE_PUBLISHABLE_KEY` | server | Public-scope project API key, sent as `apikey`; signed-in JWTs are separate. |
| `ASTRA_GUEST_DATABASE_URL` | server secret | Dedicated least-privilege login with only the `astra_guest_gateway` capability; never use the migration owner, `postgres`, `service_role`, or a production admin account. |
| `ASTRA_DATABASE_CA_PATH` | server | Local path to trusted database CA certificate, required for a non-loopback database connection. TLS verification remains enabled. Do not put SSL mode overrides in the connection URL. |
| `RATE_LIMIT_HASH_SECRET` | server secret | At least 32 random characters, used to HMAC request identifiers before the database quota RPC. |
| `ASTRA_TRUSTED_IP_HEADER` | server, optional | `x-real-ip` or `cf-connecting-ip` only if a trusted ingress strips client-supplied copies and sets the value. Without it, a conservative shared quota applies. |
| `SUPABASE_SECRET_KEY` | server secret, optional | Needed only for admin draft uploads. Stored server-side and used through the Storage API; never passed to a browser. |

No `NEXT_PUBLIC_*` setting contains a secret. The old `GEMINI_API_KEY` configuration is not used by this backend. Worker/provider settings remain separate because a delivery worker has not been implemented.

Local development against the bundled loopback cluster:

```
npm run local:setup       # start the embedded PostgreSQL 18.4 cluster on 127.0.0.1:55438
npm run local:migrate     # apply all reviewed migrations to astra_development
npm run local:provision   # grant astra_guest_gateway LOGIN and write ASTRA_GUEST_DATABASE_URL to .env.local
npm run local:seed        # idempotently seed business settings + the two active courses (hosted UUIDs)
```

`GET /api/health/ready` returns 200 only when that guest pool answers `select 1`; it fails closed with 503 otherwise (cluster down, migrations not applied, or the gateway login not provisioned). The credential is random per `local:provision` run and never derived from `postgres`/`service_role`/the migration owner.

Supabase's current [API key guidance](https://supabase.com/docs/guides/getting-started/api-keys) distinguishes the `apikey` header from a signed-in user's `Authorization: Bearer <JWT>` header. The backend follows that distinction.

## API contract

All routes use the website origin. Mutations require that exact `Origin`; JSON bodies are capped at 16 KiB, and draft images at 5 MiB. Errors have `{error:{code,message},request_id}` without database details. Empty successes return HTTP 204. Authentication uses a verified Supabase Auth JWT. CMS login sets an HttpOnly, SameSite=Strict session cookie; each admin operation rechecks active `ADMIN` membership in `public.users`, and the database RPC checks it again.

| Route | Method | Access and behavior |
| --- | --- | --- |
| `/api/health/live`, `/api/health/ready` | GET | Process status; readiness checks PostgreSQL and Supabase API, without secret details. |
| `/api/auth/login`, `/api/auth/logout`, `/api/auth/session` | POST, POST, GET | Admin sign-in, cookie clearing, active-admin check. |
| `/api/courses`, `/api/courses/{slug}` | GET | Published course catalog. |
| `/api/courses`, `/api/courses/{id}` | POST, PUT, DELETE | Active-admin course upsert/archive through audited RPCs. |
| `/api/services`, `/api/services/grouped` | GET | Published service catalog. |
| `/api/services`, `/api/services/{id}` | POST, PUT, DELETE | Active-admin service upsert/archive through audited RPCs. Service duration and staff count are required. |
| `/api/appointments/availability` | GET | Scoped database availability check; not a reservation. |
| `/api/appointments` | POST, GET | Idempotent guest request, or admin list. New requests start `PENDING`. |
| `/api/artists?service_id={id}` | GET | Admin-only list of active staff qualified for a service; final availability is checked by the booking RPC. |
| `/api/appointments/{id}/action` | PUT | Active-admin status and staff assignment RPC with version and command key. |
| `/api/enrollments` | POST | Idempotent guest enrollment request through database RPC. |
| `/api/inquiries` | POST, GET | Idempotent guest inquiry, or admin list. |
| `/api/inquiries/{id}/status` | PUT | Active-admin, audited status transition. |
| `/api/testimonials` | GET, POST | Published testimonials, or consented guest submission held for moderation. `include_unapproved=true` requires admin. |
| `/api/testimonials/{id}/approve` | PUT | Active-admin moderation. `DELETE /api/testimonials/{id}` hides rather than erases. |
| `/api/subscribe` | POST, GET | Consent-based newsletter request stays `PENDING`, or admin list. |
| `/api/subscribe/{id}` | DELETE | Admin unsubscribe; preserves consent history. |
| `/api/storage/drafts` | POST | Admin-only PNG/JPEG/WebP upload with size and signature validation. |

Guest requests use server-side validation, the database quota RPC, then a scoped `astra_guest_gateway` RPC. Browser identities and admin flags are never accepted as authoritative request fields. Caller-provided UUID idempotency keys are retained across retry; the database decides replay ownership and conflicts. Deleting customer inquiries and unauthenticated modification/cancellation of existing appointments have no reviewed RPC and remain unavailable.

## Deployment order and operations

1. Back up the managed database and confirm its migration ledger and existing object/ACL state. Migrations 001–007 are the verified baseline; apply the additive 008 migration only to the intended environment after reviewing its impact and running its privilege checks. Never replay already-applied migrations or edit their SQL.
2. Provision a dedicated restricted guest login and verified TLS connection. Validate managed custom-role pooling and the final effective grants. Configure the API, Auth, Storage and server-only settings in the deployment secret store. Configure the trusted ingress header only if the ingress enforces it.
3. Deploy the Next.js server after the database is ready. Check `/api/health/ready`, Auth login, active-admin and ordinary-user access, guest requests, booking conflicts, moderation, and Storage using test identities in the target environment. Watch structured status/code/request-id logs; they omit request bodies, JWTs and credentials.
4. Set up backups, restore drills, resource limits, connection pooling, alerting, and a notification worker before treating the system as operationally ready. The current API queues database notification records but does not deliver email or confirm newsletter subscriptions. Draft media upload has no reviewed publish/association workflow. Managed Auth-schema privileges, Supavisor behavior, hosted TLS/networking, and branch cleanup remain separately unverified.

Rollback of application code must respect the database migration already applied. Migration 008 adds columns and functions and is not automatically reversible; plan rollback against backups and dependent data before deployment. Never reset the main project to rerun tests.
