# Astra — phased implementation and approval plan

Revision 2. Phase 0 complete; Next.js + Supabase architecture approved. Revised multi-staff database/security proposal awaits pre-migration review. Application source and official logo remain unchanged.

## Approval gate

The owner approved the Next.js + Supabase architecture and clarified concurrent staff-based capacity. The latest instruction says: “Before implementing the database migrations, show the proposed schema, relationships, appointment-conflict strategy, and RLS policies for review.” This revision fulfills that checkpoint. It does not ask for architecture approval again, publish a site or create database migrations.

Review DATABASE_DESIGN.md revision 2: artist-specific assignments, eligibility and dated availability, variable-duration/count snapshots, atomic confirmation, per-artist overlap exclusion, schedule-edit coordination and operation-specific RLS/grants. The previous global one-appointment limit is superseded.

## Phases and acceptance gates

| Phase | Deliverable | Completion evidence |
|---|---|---|
| 0 — Audit | PROJECT_AUDIT.md, architecture, database design, this plan | Source/config review; baseline type/lint/build outcomes recorded |
| 1 — Approved foundation | Recoverable project baseline; reconcile one lockfile, framework/lint compatibility; fix existing defects; shared validation contracts | Frozen install, lint and type check pass; production build no unresolved packaging issues |
| 2 — Supabase/migrations | Reviewed revision-2 schema, btree_gist, grants/RLS, scoped function roles, scheduling triggers, private storage, generated types | Fresh DB migration and staging upgrade pass; role matrix and per-artist concurrency tests pass; no demo business seeds |
| 3 — Backend request flows | Validated create-enrollment/appointment/inquiry endpoints, idempotency, distributed limits, safe errors | Invalid input rejected; successful DB save required; DB failures never show success; rollback tested |
| 4 — Branding/public shell | Byte-identical official JPEG, sampled colors, refined existing header/footer, accessible shell, restrained motion | Logo hash matches original; keyboard review and responsive shell at all specified widths |
| 5 — Academy | Academy landing, catalog, course detail, course-aware enrollment links | Catalog handles 0/1/3/4/many entries; inactive/unknown course hidden; verified content only |
| 6 — Salon | Service eligibility, dated business/staff windows, leave, variable-duration requests and atomic staff confirmation | Same-staff overlaps fail; different-staff concurrency succeeds; exact staff count, capacity, leave races and pending semantics tested |
| 7 — Forms and remaining public pages | Conditional Join Us form, about/contact/team/portfolio, honest policy placeholders; legacy route compatibility | Required/optional fields correct, accessible errors/loading/network recovery; no fake contact/reviews |
| 8 — Staff authentication | Login/logout/recovery, session verification, protected admin layout/endpoints, controlled bootstrap | Valid/invalid/expired login tests, anonymous/non-admin/disabled-admin rejection |
| 9 — Admin operations | Dashboard, request lists/statuses, catalog/team/portfolio/settings CRUD, secure image publishing, legacy reviews/newsletter migration | Allowed CRUD works; unauthorized operations fail server/DB-side; archive keeps request references intact |
| 10 — Notifications | Provider adapter, transactional outbox, protected worker/retries, staff and customer templates | No mail claim before delivery; not-configured state safe; provider failure/retry/deduplication verified |
| 11 — Security/privacy hardening | Rate-limit tuning, origin/CSRF checks, upload limits, error redaction, private data policies, approved retention | Abuse and authorization tests pass; no secrets in client bundles; safe image decode/type/size rejection |
| 12 — Accessibility/SEO/performance | Metadata/canonicals/social, sitemap/robots, factual structured data, image sizes, configurable non-invasive analytics | Keyboard/focus/contrast/reduced-motion checks; metadata audit; no customer data in analytics |
| 13 — Integrated QA | Test matrix below, browser regression, staging review | Every required acceptance test passes; failures and untested external dependencies explicitly recorded |
| 14 — Deployment preparation | Environment template, README/runbooks, CI, backup/restore plan, staging smoke test and release checklist | Target-host build succeeds; real DB/mail/admin configuration tested; owner reviews launch content and destination |

Security enforcement is added with each endpoint and migration; phase 11 is a review/hardening phase, not permission to leave earlier routes unprotected.

After every major implementation phase: run type checking, lint, the relevant automated tests and the production build; fix failures before proceeding. For this documentation-only audit, baseline failures are recorded and remain part of the approval-gated implementation backlog. Do not hide failures by disabling checks. Keep commits or recoverable snapshots small and associated with a phase.

## Required test matrix

- Authentication/authorization: valid and invalid login; expiry/revocation; anonymous and signed-in non-admin API calls; disabled admin; valid admin; attempts to change role or bypass the server directly.
- Enrollment: valid request, malformed email, missing/oversized fields, invalid/inactive course, duplicate retry and database failure.
- Appointments: valid pending request, invalid/inactive service, malformed date/time, past instant including today, outside business hours, duration snapshot, adjacent appointments, overlapping confirmations in two real concurrent sessions, legal/illegal transitions and DB failure.
- Inquiries: valid optional phone, required message, empty/oversized content, spam rejection, successful persistence, failure states.
- Admin: create/update/archive each content type; safe search/pagination; protected customer detail; optimistic conflict handling; internal notes never exposed publicly.
- Uploads: valid images, disguised non-image, SVG rejection, oversized bytes/dimensions, unauthorized upload, safe object path and publication lifecycle.
- Notifications: absent config, success, provider timeout/failure, retry, no duplicate notification on request retry, request remains saved after mail failure.
- Browser: complete guest flows and staff tasks; empty and populated catalogs; slow/offline network; keyboard-only dialogs and navigation; focus/error announcements; legacy redirects and route titles.
- Responsive: 320, 375, 390, 768, 1024 and 1440 px; nav, hero, logo legibility, all forms, galleries, admin tables and dialogs. Record overflow and touch-target results, not just screenshots.

Use synthetic clearly labeled test fixtures in the test database only. Never send test emails to actual customers.

## Inputs still needed

Booking capacity rule is now confirmed: simultaneous appointments require different available eligible staff, with no staff overlap. Needed before live booking configuration: whether another backend exists, actual staff roster and service qualifications, business timezone/currency, dated opening/shift windows, leave, service durations and required staff count. Do not infer five actual artists from the example. Specialist roles or staggered involvement require a later extension if needed.

Needed before publishing content: actual course/service names and descriptions, prices if public, duration/schedules, team biographies and permissioned photos, portfolio rights/alt descriptions, genuine testimonials with publication permission, real address/email/phone/social URLs, verified claims and owner-approved privacy/terms text. Until supplied, use honest empty states or clearly labeled drafts; do not invent business facts.

Needed for connected staging/production: Supabase project access through a secure setup, staff admin identity, hosting destination/domain, email provider and verified sender, staff recipient, backup/retention decisions and optional monitoring/analytics choice. Keep secrets in environment settings, not chat, documents or source control. Application and tests can be developed before production credentials exist, but real integration cannot be marked verified without them.

## Release stop conditions

Do not call the application production-ready while any of these remain: simulated saving, unverified RLS/authorization, untested concurrent booking protection, failed lint/build/test gate, missing secure admin setup, missing real DB/mail configuration, unexplained deployment warnings, demo/fake business content, placeholder legal pages, unverified domain/HTTPS, or untested backup recovery.

No deployment has been performed. Approval of this plan does not itself supply missing business facts or configure external services.
