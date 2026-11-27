# Astra — proposed database design

Revision 2 — staff-based capacity. Next.js + Supabase architecture approved by the owner. This revised schema/security design is for review **before migrations**; no migration has been created or applied. It supersedes the earlier single-concurrent-appointment proposal. PostgreSQL version and `btree_gist` availability must be verified against the chosen Supabase project.

## Approved booking requirements

Capacity comes from distinct active, qualified, available artists/staff, not an unlimited number of appointments or a hardcoded business-wide slot count. Different staff can work simultaneously; one staff member cannot serve two overlapping appointments. A request starts PENDING and does not promise or reserve capacity. Confirmation assigns the required staff atomically. The join-table design supports several staff on one appointment without replacing the appointments table.

“Artist” below includes makeup artists and other service staff. A schedulable artist is not automatically an admin or even an account holder. Initially only authorized ADMIN accounts can manage bookings; ordinary staff self-service is not introduced by this design.

## Conventions

Use UUID primary keys, `created_at`/`updated_at` as `timestamptz`, server-owned timestamps and update triggers. Text is plain text, not arbitrary HTML. Required strings reject whitespace-only values. Proposed maximums: name 120 characters, email 254, phone 32, customer message 4,000, catalog description 10,000. Normalize email for comparisons without altering the delivery address unnecessarily; phone remains text and gets server-side validation. Prices use `numeric(12,2)` with nonnegative checks, never floating-point. Null price means unpublished/unknown, not free. A price requires a confirmed ISO currency code.

Public catalog records are inactive by default until reviewed. Sort order is a nonnegative integer. Slugs are unique lowercase hyphenated identifiers, with stable redirects considered if changed later. Store image object paths and derive delivery URLs rather than accepting arbitrary remote URLs from public clients.

## Tables and fields

All ordinary content and request tables include the common ID/timestamps above unless stated otherwise.

| Table | Proposed fields beyond common columns | Purpose |
|---|---|---|
| `users` | `id` references `auth.users`; `name`, optional `phone`, `role` fixed to ADMIN, `active` | Staff profile/admin membership only. Auth owns email/password; do not duplicate passwords or create guest user rows |
| `courses` | `name`, `slug`, `description`, `duration_label`, nullable `price`, nullable `currency`, `image_path`, `image_alt`, `learning_outcomes text[]`, `requirements`, `schedule_text`, `active`, `featured`, `display_order` | Course details; optional content stays empty until verified |
| `services` | `name`, `slug`, `category`, `description`, positive integer `duration_minutes`, positive integer `required_staff_count` default 1, nullable `price`, `currency`, `price_is_from`, `image_path`, `image_alt`, `active`, `display_order` | Duration and staffing requirement supplied by the business; no fixed time slot |
| `artists` | `name`, `slug`, `title`, `bio`, `image_path`, `image_alt`, `is_faculty`, `active`, `published`, `display_order` | `active` controls scheduling; `published` separately controls public team listing. No personal contact details or account privileges in public artist records |
| `artist_services` | composite PK `(artist_id, service_id)`, `active` | Explicit qualification/eligibility for a service; no assumption every artist can perform every service |
| `business_opening_windows` | `starts_at`, `ends_at` | Explicit dated UTC opening intervals derived from approved local business hours; no window means closed |
| `artist_availability` | `artist_id`, `starts_at`, `ends_at` | Explicit dated work intervals; breaks split windows. MVP avoids inferred recurring schedules |
| `artist_time_off` | `artist_id`, `starts_at`, `ends_at`, `active`, optional private `reason` | Leave/blocked intervals overriding availability; never public |
| `enrollments` | `customer_name`, `customer_email`, `customer_phone`, `course_id`, optional `preferred_start_date`, `message`, `status`, optional `internal_notes`, `submission_key`, `payload_digest` | Guest academy requests |
| `appointments` | `customer_name`, `customer_email`, `customer_phone`, `service_id`, `starts_at`, `ends_at`, `booking_timezone`, `duration_minutes_snapshot`, `required_staff_count_snapshot`, `status` default PENDING, `message`, optional `internal_notes`, `submission_key`, `payload_digest`, `version` default 1 | Request and duration/staffing snapshot. Initial UI uses “any available staff”; admins make final assignments |
| `appointment_staff` | composite PK `(appointment_id, artist_id)`, `starts_at`, `ends_at`, `occupies_capacity`, `assigned_at`, `assigned_by` | Many-to-many staff assignments. Range and occupancy are database-maintained copies of parent state needed for the exclusion constraint, never client input |
| `inquiries` | `name`, `email`, nullable `phone`, `message`, `status`, `submission_key`, `payload_digest` | General inquiries; phone optional, message required |
| `portfolio` | `title`, `category`, `image_path`, required `alt_text`, `display_order`, `active` | Editorial work gallery; no detail slug until a real detail-page need exists |
| `business_settings` | singleton `id=1`, `business_name`, nullable public `email`, `phone`, `address`, `social_links jsonb`, `timezone`, `currency` | Approved public information; opening windows are the scheduling source of truth. Never store provider secrets/private notification recipients here. This singleton also serves as the scheduling configuration lock |
| `testimonials` | `name`, optional `role_label`, `stars`, `comment`, optional `image_path`, `publication_consent_at`, `approved_at`, `approved_by`, `active` | Preserve existing stories/moderation concept; no fake seeds, no automatic publication |
| `newsletter_subscriptions` | `email`, `status`, `consent_at`, `confirmed_at`, `unsubscribed_at`, hashed confirmation/unsubscribe token and expiry | Preserve newsletter intent with consent and confirmation/unsubscribe lifecycle; never infer opt-in from booking |

Three supporting tables are justified by current requirements rather than future speculation:

| Private table | Fields and purpose |
|---|---|
| `notification_outbox` | `id`, exactly one nullable FK among appointment/enrollment/inquiry/testimonial/subscription IDs, `event_type`, `audience`, `dedupe_key`, `status`, `attempts`, `available_at`, `locked_until`, `provider_message_id`, `last_error_code`, `created_at`, `sent_at`; transactional delivery and retry bookkeeping without copied message/PII blobs |
| `request_rate_limits` | composite key `(scope, subject_hash, window_start)`, `count`, `expires_at`; atomic distributed throttling, cleanup after expiry |
| `admin_audit_events` | `id`, nullable `actor_id`, `action`, `entity_type`, `entity_id`, `created_at`, minimal before/after status metadata; append-only trace of status changes and content actions, no full customer payloads |

Place supporting tables in a non-exposed schema. Availability, eligibility and assignments are now required for the approved staff-capacity model. No payments, customer accounts, coupons, room/equipment calendars or automatic recurring-shift engine are proposed. Admins enter actual dated windows, optionally in batches; public availability queries are bounded to those dates. Missing schedules fail closed rather than implying unlimited availability.

## Relationships and deletion behavior

- `users.id -> auth.users.id`: one-to-one; remove staff profile on auth-user removal. Admin audit actor uses SET NULL so actions retain history without a dangling identity.
- `enrollments.course_id -> courses.id`: many-to-one, RESTRICT deletion; archive course instead.
- `appointments.service_id -> services.id`: many-to-one, RESTRICT deletion; archive service instead.
- `testimonials.approved_by -> users.id`: SET NULL on user removal; publication timestamp remains.
- Outbox has actual nullable foreign keys with a check that exactly one source FK is populated; source deletion cascades delivery jobs according to retention policy. No unconstrained polymorphic request reference.
- `artist_services.artist_id -> artists.id`, `.service_id -> services.id`: many-to-many eligibility, RESTRICT deletion; deactivate instead.
- `artist_availability.artist_id` and `artist_time_off.artist_id -> artists.id`: RESTRICT; historical staff retained.
- `appointment_staff.appointment_id -> appointments.id`, `.artist_id -> artists.id`: many-to-many, RESTRICT; no cascade that could erase a confirmed reservation. Retention deletion must explicitly remove children in an authorized transaction.
- `appointment_staff.assigned_by -> users.id`: SET NULL if an admin account is removed; retain assignment history.
- One appointment needs exactly its snapshotted number of distinct assigned staff when CONFIRMED/COMPLETED. The same person cannot count twice. Initially all assigned people must be eligible for the service and available for its full interval.
- Do not add a guest `user_id`: guests have no account, and matching email does not prove identity. Contact snapshots on each request are intentional historical records.

## Indexes and constraints

- Unique course/service/artist slugs and unique per-table submission keys; reject reused idempotency keys with a different normalized payload digest.
- Unique normalized newsletter email; unique notification deduplication key by event/source/audience.
- Foreign key indexes on enrollment course, appointment service, testimonial approver and outbox source IDs; eligibility reverse lookup `(service_id, artist_id)`; assignment reverse lookup `(artist_id, appointment_id)`.
- GiST exclusion index on occupied artist/time ranges; staff availability/time-off lookup indexes on artist and interval; business opening interval index. Normalize adjacent opening/work windows where possible and reject overlapping duplicate work windows for one artist.
- Request indexes `(status, created_at desc)`; appointment `(status, starts_at)` for pending/upcoming lists; content `(active, display_order)` and featured course index where justified.
- Use server pagination from the start. Add trigram search indexes only after measured need; use parameterized search, never interpolated SQL.
- Check all price/duration/rating/enum/string limits; paired image path/alt requirements for published content; 1–5 stars; settings singleton; validate settings JSON shape in both server and database functions.
- Only server functions set request status/timestamps. Active course/service checks happen inside the creation transaction while holding an appropriate row lock; an FK alone cannot enforce active status.
- Generate `ends_at` server-side from the validated service duration at creation. Snapshot the duration so later menu edits do not move old bookings. Require `ends_at > starts_at` and consistency with the duration snapshot.
- Validate current/future time in transaction functions/triggers, not a permanent CHECK involving `now()` that would become false as time passes.

## Booking time and variable durations

The form submits a local date/time. The server uses the **owner-confirmed IANA business timezone**, rejects malformed/nonexistent local times and resolves ambiguous daylight-saving times explicitly rather than guessing. Store UTC instants (`starts_at`, `ends_at`) plus the timezone snapshot; local date/time are derived for display, not maintained as competing sources of truth.

Service duration and required staff count are read from trusted database rows at request creation and snapshotted. Customer cannot override either. A 45-minute service at 10:00 ends at 10:45; a 90-minute service ends at 11:30. The entire interval, not just its start, must fit within both business opening and each assigned artist's availability, with no time-off or occupied interval overlap. All dates/times must be finite, intervals nonempty, and start strictly in the future at request creation and confirmation. Check current database time after waiting for locks (not just transaction-start time).

Changing the menu duration/count must not silently alter existing pending or confirmed requests. Admin confirmation shows the snapshot and highlights changed service settings. Updating a pending request uses an explicit refresh operation that replaces snapshots, recalculates its end, increments version and revalidates. Confirmed service/time/duration/assignments are immutable in this first release; cancel and create a new request for changes. Role-specific staffing or staggered staff involvement can later extend the junction/requirement model; this release reserves every assigned person for the whole service and cannot express specialist-plus-assistant requirements without that extension. No cleanup buffers or room/equipment capacity are silently assumed.

## Database conflict constraint and integrity

Proposed constraint on **appointment_staff**, shown for review only (not a migration):

```sql
EXCLUDE USING gist (
  artist_id WITH =,
  tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (occupies_capacity);
```

Requires `btree_gist` for UUID equality alongside the range overlap operator. It prohibits overlapping occupied rows for the same artist, while allowing other artists at the same time. Half-open `[start,end)` intervals permit adjacent appointments. There is **no global unique appointment-time constraint**. [PostgreSQL range constraints](https://www.postgresql.org/docs/current/rangetypes.html).

The assignment copies must not drift from their parent:

1. BEFORE assignment INSERT/UPDATE trigger locks/reads the parent, derives interval and occupancy (`CONFIRMED` or `COMPLETED`), and rejects attempts to supply inconsistent values. Parent changes synchronize children within the same transaction.
2. Deferred constraint triggers on both parent and assignment changes check final state at commit: CONFIRMED/COMPLETED has exactly N distinct assignments with matching times and true occupancy; PENDING/REJECTED has no assignments; CANCELLED retains any historical assignments with false occupancy. Eligibility/availability are validated on confirmation, not retroactively against historical completed work when staff qualifications later change.
3. Reject deletion/reassignment of CONFIRMED/COMPLETED assignments except through a defined transition/retention operation. Terminal-state times/staffing snapshots cannot be edited by ordinary CRUD. Completion retains historical occupancy; cancellation releases capacity atomically and records who acted.
4. App roles have no direct DML grants on scheduling tables. Validated database functions enforce transitions, current time, availability and staff qualification; constraints remain independent protection against conflicting inserts. Database-owner maintenance remains privileged and must be controlled operationally.

## Transaction and concurrency strategy

Creation, confirmation, cancellation and scheduling edits are database transactions, not sequences of independent HTTP updates.

**Create PENDING:** rate-limit and validate on the server; call the restricted database creation function; acquire configuration lock; read active service/snapshots; calculate interval; count distinct eligible, active staff who cover the complete interval and have no time off/reservation overlap. Reject when fewer than required are available now. Insert PENDING + outbox jobs atomically. No assignment is reserved at this point; availability can change after commit. Several pending requests can compete for the same staff, but they are requests, not unlimited confirmed bookings. Throttling handles request volume separately from staff capacity.

**Confirm:** verify live ADMIN membership; take shared scheduling-configuration lock; lock appointment row; check expected version and PENDING status; lock selected artist rows in sorted UUID order; recheck future time, active service/staff, eligibility, opening windows, shifts and time off using fresh reads after locks. Require exactly N distinct artists. Set parent CONFIRMED and insert all assignments in the same transaction; synchronize/check constraints; append audit and outbox events; commit. If any artist conflicts, the entire operation rolls back and stays PENDING—no partial reservation.

All booking transactions take `business_settings` singleton `FOR SHARE` first, then appointment (if existing), then sorted artist locks. Schedule/eligibility/active-state/timezone/opening-window edits take singleton `FOR UPDATE` first. They cannot race with confirmations, and are rejected if they would invalidate an existing future/in-progress confirmed assignment. Show affected appointments to authorized admins; do not silently cancel them. This deliberately conservative configuration lock permits concurrent normal bookings and serializes rare schedule edits. Reassess contention if measured traffic requires it. [PostgreSQL row locking](https://www.postgresql.org/docs/current/explicit-locking.html).

Use READ COMMITTED with fresh validation queries after acquiring locks; retry the whole operation on serialization/deadlock where applicable, within bounded limits. No stale snapshot may be reused as proof of availability. Cancellation and completion use the same lock order and version checks. Same-artist confirmations serialize; the GiST constraint also rejects the second conflicting writer even if an availability precheck is accidentally missed. Different-artist confirmations may both commit. Include a request/version-specific idempotency token for admin actions so repeated clicks do not duplicate events.

**Status transitions:** PENDING → CONFIRMED, REJECTED or CANCELLED; CONFIRMED → CANCELLED or COMPLETED. REJECT is only for pending requests; use CANCEL after confirmation. COMPLETED requires the scheduled end to have passed. CANCELLED/REJECTED/COMPLETED are terminal. Pending requests that age into the past cannot be confirmed; show them for staff cancellation/rejection without inventing an EXPIRED status.

## Capacity examples (illustrative, not real Astra staff/services)

| Reservation | Assigned staff | Outcome |
|---|---|---|
| 10:00–11:00 bridal service | A | Allowed when A is eligible/on shift/free |
| 10:00–10:45 party service | B | Allowed concurrently when B is eligible/on shift/free |
| 10:30–11:15 another service | A | Rejected: overlaps A's occupied interval |
| 11:00–11:45 next service | A | Allowed if the full interval is available |
| 10:00–11:00 two-person service | C and D | Allowed only if both are eligible/free for the whole interval |
| Same two-person service with only C free | C | Cannot confirm; partial staffing prohibited |

Five eligible available artists permit at most five overlapping one-person services at an instant. One two-person service leaves at most three artists for other overlapping one-person services. Qualifications, shifts, leave and service length can lower capacity further. A team member listed publicly or an unqualified/off-shift artist does not add capacity.

Enrollment transitions: PENDING → CONFIRMED or REJECTED; CONFIRMED → CANCELLED or COMPLETED. These describe enrollment administration, not a claim of certification. Inquiry transitions: NEW → READ or RESOLVED; READ → RESOLVED. Enforce transition rules at the database boundary as well as in UI controls.

## RLS and privilege strategy

Enable RLS and explicitly restrict grants on every exposed table. Deny anonymous reads/writes of customer records and staff membership. Expose only active public content and approved testimonials. Staff reads require an active ADMIN membership check; users cannot edit their own role or active flag. Keep membership-check helpers in a private schema with fixed search path, minimal return value and no caller-controlled SQL to avoid recursive policy evaluation.

Use verified admin JWTs for session-scoped read operations and admin RPCs. For guest creation, propose a dedicated `astra_guest_gateway` PostgreSQL LOGIN role used only by Next.js through a server-side pooled connection, with EXECUTE on guest creation/availability functions only, no table access, no admin-function access and no BYPASSRLS. This prevents direct anonymous Supabase writes from bypassing Next's abuse controls without giving the guest endpoint a service-role key. Provision its credential through deployment secrets, never a committed SQL password. Confirm target Supabase pooler support/configuration during setup; do not silently replace it with a broadly privileged key if unavailable.

Database functions use a dedicated NOLOGIN executor owner with only required object privileges and explicit executor-role policies. SECURITY DEFINER functions have fixed empty search paths, fully qualified object references and no dynamic SQL from user input. Revoke default EXECUTE from PUBLIC/anon; authenticated callers receive only named admin functions, each of which checks `auth.uid()` and live ADMIN membership internally. Knowing a function name, having an ordinary login, or owning an artist profile grants no rights. The executor role is not granted as membership to application roles. Review each function's owner/grants and security context. [Supabase function security](https://supabase.com/docs/guides/database/functions).

RLS does not restrict a service-role credential: keep any provisioning/storage administrative key isolated from request handlers and client code. Worker access uses a separate limited role and named lease/acknowledge/retry functions. Privileged functions are part of the security boundary and repeat validation even when called outside the Next UI. [Supabase RLS documentation](https://supabase.com/docs/guides/database/postgres/row-level-security).

| Data | Anonymous | Authenticated non-admin | Active admin | Worker |
|---|---|---|---|---|
| Active catalog/team/portfolio/public settings | Read approved fields; artists require active AND published | Same public read | Manage via authorized functions | None |
| Customer requests/subscribers | None directly | None | Paginated read and permitted operations | Minimal delivery access through restricted functions |
| Staff membership | None | Own safe profile if needed; no promotion | No role promotion from normal CMS | None |
| Eligibility, shifts, opening windows, leave, assignments | No direct access | None | Read through RLS; writes only through admin scheduling functions | None |
| Testimonials | Approved/active projection only | Same | Moderate/manage | Minimal acknowledgement access |
| Outbox/rate limits/audit | None | None | Limited operational/audit view through server | Lease/send/update via dedicated server access |

### Concrete policy and grant plan

These are proposed policies, not applied SQL. `is_active_admin()` returns a boolean for verified `auth.uid()` against the private membership check; it accepts no user ID from the caller.

| Tables | SELECT policy | INSERT / UPDATE / DELETE policy for browser roles |
|---|---|---|
| courses, services | anon/authenticated: `active = true`; authenticated admin: all | No direct grants/policies; admin catalog functions only |
| artists | anon/authenticated: `active AND published`; authenticated admin: all | No direct grants; scheduling-aware admin function controls active changes |
| portfolio | anon/authenticated: active; admin: all | No direct grants; admin publishing functions only |
| business_settings | Approved public fields only; internal settings kept elsewhere | No direct grants; admin function, including scheduling lock and timezone-change validation |
| appointments, appointment_staff, enrollments, inquiries, newsletter_subscriptions | authenticated only: `is_active_admin()` | No direct grants; named create/transition/retention functions only |
| artist_services, business_opening_windows, artist_availability, artist_time_off | authenticated only: `is_active_admin()` | No direct grants; scheduling functions only |
| users | authenticated: own safe profile or active admin; no anonymous access | No application writes; controlled bootstrap/provisioning only |
| testimonials | Approved, active, consented public projection; admin all | No direct writes; submission/moderation functions only; private fields excluded from public projection |
| private outbox/rate limits/audit | No raw browser access | Dedicated role/functions only; audit append-only for app roles |

Apply RLS and explicit grants together; a policy never substitutes for a grant review. Test all four operations for every role. Internal executor policies permit its narrowly granted operations, so functions must authorize admin callers before any privileged read/write. Public artist rows must contain only publishable fields. Outbox lease functions return only the minimum customer details needed by the protected mail worker; never expose them to unauthenticated HTTP callers.

The public availability endpoint accepts service and bounded date range, derives database-controlled duration/count, and returns slots with `requestable: true/false`, not staff calendars, private leave reasons, customer names or booking IDs. It does not reveal exact free-staff counts and promises no hold. Rate-limit it and the guest submission functions through the gateway; reject unexpected origins at Next's write boundary. Staff/admin mutations additionally verify sessions, CSRF/origin as applicable, and live DB membership. Database role and RLS tests must include direct RPC calls to prove server UI restrictions cannot be bypassed.

Do not expose internal notes through views, exports, error messages or mail templates. Security-invoker views or explicit safe projections must preserve the policy boundary. Private drafts in Storage use private access; public published media must contain no sensitive data. Deactivation of a content row alone is not image revocation. [Storage policies](https://supabase.com/docs/guides/storage/security/access-control).

## Retention, reliability and migration safety

Owner must decide retention periods with appropriate business/legal input; this proposal invents no legal retention requirement. Cover unconverted leads, completed requests, unsubscribed records, moderation submissions, outbox history, abuse identifiers, audit events and backups. Implement configurable cleanup after approval; preserve only minimal suppression data where needed for unsubscribe handling.

Restrict exports; log access without copying customer messages. Backups must have restricted access, documented retention and a tested restore process. Deletion/anonymization must include related jobs, images and derived exports; document when backups expire. No production personal information in development fixtures.

Migrations must be versioned, reviewed, tested on an empty database and staging, and paired with recoverability notes. Do not import the README's invented example data. If an existing backend is supplied, inventory IDs/data and map legacy mixed inquiries into the correct new tables before migration. Preserve the original export and validate record counts and foreign keys.

## Acceptance tests before approval to deploy

Test role access for anonymous, ordinary signed-in, disabled admin and active admin identities; protect membership promotion and direct RPC bypass. Also test the guest gateway cannot SELECT customer tables, change status or execute admin functions, and the worker cannot create bookings. Test valid/invalid/missing fields, inactive/deleted catalog choices, transaction rollback and idempotent retries. Mocks alone cannot establish RLS or concurrency correctness.

Required real database concurrency cases:

- Same artist overlapping appointments: only one confirmation commits; different artists: both commit.
- Exact boundary adjacency passes; partial overlaps and long services spanning short bookings fail.
- N-person requirement needs N distinct qualified, on-shift artists for the whole interval; duplicate artist IDs fail.
- Failure for the last assigned artist rolls back all earlier assignments/status/outbox/audit effects.
- Five eligible free artists accept five overlapping one-person confirmations; sixth fails. Fewer qualified artists or multi-person services reduce capacity.
- Competing confirmation/cancellation and repeated clicks are versioned/idempotent; completed records keep history; cancelled appointments free capacity.
- Leave, shortened shifts, deactivation, qualification removal and opening-hours edits racing with confirmation yield a valid final state or an explicit rejection, never an invalid booking.
- Pending past requests cannot confirm; same-day past times fail; recheck time after lock waits; malformed/ambiguous timezone inputs fail safely.
- Malicious assignment insert with false occupancy or mismatched interval, confirmed parent with missing children, direct status update and role-forging attempts fail.
- Service duration/count edits preserve existing snapshots; requests with no configured opening/staff windows are unavailable.

Confirm request+outbox atomicity, duplicate worker delivery handling, missing mail configuration behavior and PII-free public availability responses. These are future acceptance tests; no database exists in this delivery to run them yet.

## Decisions required before migrations

Architecture approval is already recorded. Review this revised staff-assignment schema, transaction strategy and access policies before migrations are written. The one-person global capacity assumption is withdrawn. Actual artist count, timezone, hours, qualifications, service durations/counts and shift dates are configuration inputs before accepting live bookings; do not seed five invented artists from the user's example. Supply any existing backend/database before its functionality is superseded. No account secrets need to be pasted into this document or chat.
