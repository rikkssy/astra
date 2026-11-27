# Astra — proposed architecture

Revision 2: Next.js + Supabase architecture approved. Staff-based booking/security design awaits the user's requested pre-migration review; implementation has not begun. Read alongside PROJECT_AUDIT.md and DATABASE_DESIGN.md (revision 2).

## Decision

Use the existing Next.js App Router application for public pages, admin views and server endpoints. Use Supabase for PostgreSQL, staff authentication and image storage. Keep guest request forms account-free.

Two reasonable choices exist: (1) Next.js server routes plus Supabase, or (2) retain a separate FastAPI backend. Recommend (1), since only the frontend is supplied and it avoids maintaining two servers. If an existing backend/database is supplied, inspect it before adopting this recommendation or migrating data. Do not perform a major framework upgrade merely to implement the requested features; first reconcile supported, patched dependency versions and a reproducible lockfile.

## Boundaries and structure

```text
Browser
  Public server-rendered pages + small interactive form/gallery components
  Admin UI with verified staff session
       |
       v
Next.js route handlers / server-only business services
  validation -> authorization / abuse checks -> database operation
       |                         |
       v                         v
Supabase PostgreSQL          Supabase Storage
  constraints + RLS             validated brand/content images
  transactional mail outbox
       |
       v
Protected notification worker -> replaceable email provider
```

Proposed modules: `lib/server/auth`, `lib/server/requests`, `lib/server/catalog`, `lib/server/notifications`, `lib/validation`, `lib/supabase`, `components/forms`, `components/admin`, `supabase/migrations` and `supabase/tests`. Generate types from the approved schema. Keep secrets and privileged clients in server-only modules. An ORM is not required for this initial schema.

## Route map and compatibility

| Route group | Plan |
|---|---|
| `/` | Balanced academy + salon homepage, two primary hero choices |
| `/about`, `/academy`, `/salon` | Brand/academy/salon introductions containing verified content only |
| `/academy/courses`, `/academy/courses/[slug]` | Active course catalog and details |
| `/salon/services`, `/salon/services/[slug]` | Active categorized service catalog and details |
| `/portfolio`, `/team` | Published, authentic work/team content; honest empty states until supplied |
| `/contact` | Confirmed contact details and link into inquiry flow |
| `/join-us` | One canonical form with academy, salon and general inquiry modes |
| `/enroll` | Redirect to `/join-us`, preserving valid selection query parameters |
| `/services` | Preserve legacy combined overview initially, linking to new catalogs; avoid an ambiguous redirect that loses academy intent |
| `/stories` | Retain route for approved genuine testimonials; remove unverified hardcoded reviews after backup |
| `/privacy`, `/terms` | Clearly identified business-text placeholders until owner supplies approved wording |
| `/admin/login` | Staff login; no public staff registration |
| `/admin` | Redirect to `/admin/dashboard` |
| `/admin/dashboard`, appointments, enrollments, inquiries, courses, services, artists, portfolio, settings | Protected operational pages with paginated lists and content editors |
| `/cms` | Redirect to protected admin; never retain a second unguarded dashboard |

Newsletter and testimonial management are existing features to preserve in the migration. Their extra endpoints/admin sections remain secondary to booking and enrollment. No unsolicited marketing is sent simply because someone submitted a booking.

## Server contracts

- `POST /api/enrollments`, `/api/appointments`, `/api/inquiries`: bounded JSON payload, honeypot, shared schema validation, distributed rate limit, active course/service checks and database transaction. Public clients cannot set status, role, recipient, duration or internal notes.
- Return only a minimal receipt, request reference and accurate delivery state. Never return customer records from a public lookup endpoint.
- Request-specific idempotency keys prevent duplicate records after retries; stored payload digest detects incompatible reuse. Only repeat the original minimal receipt.
- Admin GET endpoints paginate/filter on the server. PATCH endpoints whitelist fields, verify the current admin and enforce database status rules. Content is archived by default; customer data deletion follows approved retention policy.
- Protect all writes with origin/CSRF controls appropriate to cookie auth. Do not rely on menu visibility or middleware as the authorization boundary.
- Missing configuration produces a useful unavailable state, not a false success. Validation errors identify fields; internal errors expose a safe reference, not database details.

## Authentication and authorization

Use Supabase's cookie-based SSR integration. Verify identity server-side and check active admin membership for each sensitive operation; do not trust a client-supplied role or unverified session object. Bootstrap the first admin via a controlled Supabase administrative step; never ship a test password or public role-assignment route. Include sign-out, session expiry and recovery. Use the Next 15-compatible middleware integration if remaining on Next 15; current Next 16 `proxy.ts` examples must not be copied blindly. [Supabase SSR guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs).

Admin operations use verified sessions, active admin membership and RLS. Artists are scheduling resources, not automatically admin accounts. Guest creation uses a dedicated limited PostgreSQL gateway role and pooled server connection, with EXECUTE only on named guest functions; no customer-table reads or admin mutations. This requires a small server-side PostgreSQL driver in addition to Supabase's session client. Do not put connection secrets/service-role credentials in `NEXT_PUBLIC_*`. Function execution grants and RLS are specified in DATABASE_DESIGN.md. [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Booking behavior

The customer requests a service and preferred local date/time. The server derives duration/staff-count snapshots, checks future time, dated opening windows and whether enough distinct qualified staff are active, on shift, not on leave and free throughout the interval. Public responses contain only requestable/unavailable information, never private staff schedules or customer details. Missing schedule configuration means unavailable.

Pending requests do not reserve staff. Admin confirmation rechecks availability and atomically inserts one `appointment_staff` row per required artist, protected by an artist-specific GiST exclusion constraint. A conflicting artist rejects the whole transaction. Different artists may work at the same time; capacity is bounded by qualified available people. The junction supports multi-person services with exact staff-count enforcement. No unassigned appointment can be confirmed. Schedule edits and confirmations coordinate database locks so leave/shift changes cannot invalidate reservations silently.

Admin transitions are PENDING → CONFIRMED/REJECTED/CANCELLED and CONFIRMED → CANCELLED/COMPLETED. Cancellation releases assigned capacity; completion preserves historical ranges. Initial version does not edit confirmed times/assignments in place. Role-specific teams, partial-service staffing, buffers and room/equipment capacity remain explicit future extensions. Five artists in the user's example is illustrative, not a confirmed staff roster.

## Notifications and abuse controls

Commit the request and two notification jobs (staff/customer) in one transaction. A protected worker processes the outbox with leases, bounded retries and provider idempotency where available. Do not put mail delivery on the critical database-success path. Missing provider configuration leaves delivery marked not configured, logs only a non-sensitive operational event and does not claim email was sent. Admins can inspect failures and retry.

Use a database-backed atomic rate-limit bucket shared across instances, short retention and HMAC-hashed request identifiers. Trust forwarded addresses only from the configured hosting proxy. Add email/endpoint limits, payload limits and honeypot; no CAPTCHA by default. Apply login throttling as well as public form throttling. No in-memory-only rate limit for a multi-instance deployment.

## Images, branding and content

Use the unmodified official JPEG at `public/brand/astra-beauty-academy-logo.jpg`, with the rules in the audit. Apply sampled green/gold tokens and cream whitespace to existing components in stages. Avoid replacing useful layout work for stylistic reasons.

Store editable content images in Supabase Storage. Validate authorization, file byte signature, actual decoding, dimensions and size; initially allow JPEG/PNG/WebP up to a proposed 5 MB, reject SVG and executable/polyglot content, normalize non-logo uploads, strip unnecessary metadata and generate UUID paths. Upload to a private staging bucket, validate, then explicitly publish sanitized images. Separate public published media from private draft media; hiding a database row does not make a public storage object private. Use safe `next/image` sizes and explicit storage-host allowlisting. [Storage access controls](https://supabase.com/docs/guides/storage/security/access-control).

No invented prices, staff, certification, business statistics or testimonial seeds. Static brand copy can stay in code; courses/services/team/portfolio and real contact settings belong in admin-managed data.

## SEO, analytics and deployment

Add unique page metadata, approved-origin canonical URLs, Open Graph/social metadata, active-content sitemap and robots rules. Exclude admin/private routes from discovery, while retaining real authorization. Structured data must contain only verified facts. Tracking is disabled by default; a small provider adapter can emit page/course/service views and request funnel events without names, email, phone or messages.

Proposed host: Vercel or equivalent Next-compatible hosting, with separate development/staging/production Supabase environments. No accounts, subscriptions, public deployment or production migrations are part of this audit. Choose the domain, region, retention, backup/restore and monitoring configuration before launch. Recheck the standalone packaging issue in the target environment.

Environment contract to implement: public Supabase URL/publishable key; server-only limited guest-gateway database URL and worker credentials, separately isolated storage/provisioning credentials if needed, mail provider key/from/staff recipient, worker HTTP authentication secret and rate-limit hashing secret; approved application origin; optional analytics settings. Business timezone, currency, opening windows and staff availability must be configured from actual business information, not guessed from the PC timezone.
