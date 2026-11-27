# Astra database checkpoint — 23 September 2026

## Result

Local database implementation and verification completed. No backend HTTP endpoints, frontend integration, redesign or admin UI changes were made. No cloud Supabase project was contacted. Hosted/Supabase platform verification remains a gate before application work.

## Work preserved and resumed

Inspected the four existing migration files, stored schema report, 39-test output and stopped PostgreSQL cluster. Previous result was 37 passed / 2 failed; the previous disposable test databases had already been removed. Restored PostgreSQL 18.4 binaries matching the existing PostgreSQL 18 cluster after finding an unfinished binary-package change to 17. The original cluster was preserved. SHA-256 checks confirm the original four migration files are unchanged.

The two failed assertions were corrected against actual evidence: the schema has 19 foreign keys (not an assumed minimum of 20), and PostgreSQL can return RESTRICT violation 23001 rather than 23503 for the tested referenced deletion. The assertion still verifies the specific FK constraint; neither protection was disabled.

## Migrations created/applied

| Migration | State |
|---|---|
| `20260922000100_schema.sql` | Preserved; applied locally |
| `20260922000200_booking_integrity.sql` | Preserved; applied locally |
| `20260922000300_requests_and_access.sql` | Preserved; applied locally |
| `20260922000400_storage.sql` | Preserved; applied locally to Storage contract tables |
| `20260923000500_integrity_hardening.sql` | Added; applied locally |

The fifth migration requires non-NULL alt text when content images are supplied and rejects unsafe pre-existing role attributes/membership. No credentials or business data are seeded.

All five migrations applied transactionally to a fresh verification database and the new, persistent `astra_development` database on the existing loopback cluster (`127.0.0.1:55438`). A checksum-tracked second run applied zero migrations and skipped all five unchanged files. The development database was created only after confirming it did not already exist; no existing database was overwritten/reset.

## Security and schema verification

- 20 application tables; RLS and FORCE RLS enabled on all 20.
- 19 validated foreign keys; 59 indexes including the per-artist overlap exclusion; 44 policies including Storage read access.
- 26 database functions with controlled ownership/execution grants and fixed search paths for privileged functions.
- Executor, guest gateway and mail worker roles have no superuser, create-role, create-database, inheritance or BYPASSRLS powers; all remain NOLOGIN pending secure provisioning.
- Anonymous and ordinary signed-in users cannot access customer records/schedules or perform admin actions. Disabled admins are denied. Public content is filtered; publication metadata stays private.
- Browser/gateway/worker roles have no direct INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER table privileges across all 20 application tables.
- Admin status/scheduling functions require active membership. Gateway cannot invoke admin functions, even when a test supplies an admin subject. Worker can only lease/finish mail jobs.
- Confirmation reserves all required staff atomically; cancellation frees capacity. Database exclusion and deferred staffing checks provide independent integrity protection.

Full catalog definitions and policies are included in `verification/schema-inventory.json` in the deliverable archive.

## Tests run

**46 automated tests passed; 0 failed, 0 skipped.** Executed on PostgreSQL 18.4 with real transactions and separate connections for concurrency tests.

Coverage: same-artist overlap rejection; simultaneous bookings with different artists; exact multi-staff count; duplicate/insufficient/unqualified staff; five-person capacity example; full-duration and adjacent intervals; past/malformed/infinite times; pending request aging into the past; shift/opening/leave conflicts; cancellation release; forbidden status transitions; request and command idempotency; immutable snapshots; partial-assignment rollback; concurrent confirmation and schedule-edit races in both lock orders; FK/exclusion/deferred constraints; RLS and raw-write privileges; scoped roles; basic enrollment/inquiry validation; rate-limit counter; mail leases; image-alt constraints and Storage SQL policy configuration.

All database JavaScript files passed syntax checks. The original 24 archive files and website source remain unchanged. Synthetic fixtures existed only in disposable `astra_test_*` databases, which were dropped. The persistent development database contains **zero rows in all 20 application tables**, including zero staff, services, contacts, availability and admin accounts. The two storage buckets and migration ledger are infrastructure, not business seed data.

## Exact limitations / unfinished verification

The local setup is standalone PostgreSQL, **not the full Supabase stack**. Minimal Auth/Storage schema contracts are used solely by the local harness. Real JWT verification, Supabase Auth, PostgREST, custom-role Supavisor connections, Storage HTTP/uploads and hosted extension/role permissions were not tested. The CLI config targets PostgreSQL 17; local results on PostgreSQL 18.4 do not establish hosted/17 compatibility. No development Supabase project exists yet; Docker and the Supabase CLI were not installed for this run.

HTTP-level rate limiting/CSRF, real file validation, email sending, catalog CRUD endpoints and application integration belong to later phases and have not been implemented. Existing request details are immutable at this checkpoint; create a new request for changed details. No pending-detail refresh or advanced role-specific/staggered staffing workflow is claimed.

## Configuration and recommended next step

Create the development Supabase project, configure migration access securely, inspect its actual version/extensions and existing schema, then dry-run/apply these five migrations. Provision scoped gateway/worker logins and a real admin only through a secure administrative session. Run the platform-specific checks above before moving into backend implementation.

Required variable names, public/server-only separation, CLI commands and configuration locations are documented in `supabase/README.md` and the empty `supabase/environment.example`. Do not paste secrets into chat. No configuration placeholders were treated as real credentials.
