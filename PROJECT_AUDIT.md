# Astra Beauty Academy & Salon — project audit

Date: 22 September 2026. Status: audit only; architecture and database changes await approval.

## Scope and evidence

Reviewed the supplied ZIP, extracted source, all five page modules, both shared components, styles, helpers, API client, README, configuration, environment template, dependency manifests and lockfiles. The working project is `work/Astra-Academy--main-main`. The original ZIP and official logo remain unchanged. No backend account, remote database, hosting account or GitHub repository was supplied or inspected.

The README describes FastAPI and Supabase folders that are **absent from this ZIP**. Those descriptions are intended contracts, not evidence of an implemented backend. A separately maintained backend may exist elsewhere; request it before duplicating any live infrastructure.

## Current stack and architecture

| Area | Observed state |
|---|---|
| Framework | Next.js App Router; manifest `^15.4.9`, original npm lock 15.5.18, installed preview 15.5.25 |
| UI | React/React DOM; manifest `^19.2.1`, original lock 19.2.6, installed preview 19.3.0 |
| Language | TypeScript 5.9.3, strict mode enabled |
| Styling | Tailwind CSS 4.1.11, custom theme and helper classes |
| Animation/icons | Motion, Lucide React, externally loaded Material Symbols |
| Rendering | Root server layout; all five page modules are client components; baseline build prerenders those pages |
| Data access | Browser fetch wrapper in `lib/api.ts`, defaulting to `http://localhost:8000` |
| Backend | No route handlers, server actions, FastAPI source or application middleware included |
| Database/storage | No migrations, schema, Supabase clients, storage configuration or local assets folder included |
| Authentication | No login, session handling or server authorization included |
| Deployment | `output: 'standalone'`, remote-image allowlist; no host configuration, CI workflow or deployment runbook |
| Source control | No project `.git` directory in the archive/extracted project; do not assume a remote exists |

The preview setup previously added pnpm installation files alongside the original npm lock. Installed versions differ from the archive lock. Choose one package manager, reconcile versions and verify a frozen installation before implementation; do not describe the current preview as reproducing the original dependency tree exactly.

## Routes and forms

| Route | Existing behavior | Missing or unsafe behavior |
|---|---|---|
| `/` | Hero, discipline carousel, testimonial cards, newsletter form | Hardcoded unverified claims/reviews; newsletter relies on missing API |
| `/services` | Combined course and salon menu; attempts API fetch | Demo prices/content silently remain on errors or empty results; fixed `courses[0..3]` access crashes for a nonempty result shorter than four items; larger catalogs are truncated |
| `/stories` | Review grid and review-entry modal | New reviews live only in React state and vanish on reload; no persistence or moderation connection |
| `/enroll` | Name/email/phone, inquiry selector, conditional date/time | Sample personal details prefilled; submission waits 1.5 seconds then claims receipt without saving anything; no course/service/message fields, backend checks or availability |
| `/cms` | Course/service editors, review moderation, inquiry statuses, subscribers, search/retry states | Publicly reachable UI with no authentication gate; operations call missing API without application auth; no team, portfolio, settings or dedicated enrollment/appointment workflows |

Absent: about, academy landing/catalog/detail, salon landing/detail, team, portfolio, contact, privacy, terms, admin login and protected admin routes. API helpers for inquiry/review submission exist but are not used by their respective public forms.

## Reusable components and assets

- `components/Header.tsx`: responsive links, active-route styling, mobile navigation; preserve structure but replace invented emblem with actual logo, improve focus and menu semantics.
- `components/Footer.tsx`: navigation structure; replace sample address/phone, `#` social/legal links and unsupported copy.
- `app/layout.tsx`: shared shell and two-font integration; retain the architecture, add main landmark and page metadata.
- `app/globals.css`: spacing and typography tokens are a useful foundation. Reduce glass effects, glow, gradients and continuous animation while aligning brand colors.
- Course/service editor fields, search, loading/error panels, inquiry-type selection and carousel logic are useful starting points. Extract smaller components rather than retaining a roughly 1,000-line CMS page.
- `lib/utils.ts` provides `cn`; `hooks/use-mobile.ts` provides a media-query hook. Confirm actual use before retaining unused helpers.
- Photography is referenced from Google-hosted external URLs, not shipped as local files. Rights, provenance and business relevance are unverified. Do not present stock/editorial images as Astra's portfolio.

## Current visual system and logo decision

Current colors are black `#000000`, off-white `#FBF9F8`, brown-gold `#775A19`, pale gold `#E9C176`, plus navy/gray tokens. Fonts are Playfair Display and Montserrat, with widely spaced uppercase labels. Layout uses large serif headings, fine borders, generous section spacing, rounded cards and heavy celestial/glass decoration.

The official `Downloads/Logo.jpg` is a **2001 × 2001 JPEG**. Read-only pixel sampling found dominant flat green RGB (21,65,48), **#154130**, and dominant gold RGB (196,174,114), **#C4AE72**. JPEG edge pixels vary; these are sampled design tokens, not a recoloring instruction.

Proposed future path: `public/brand/astra-beauty-academy-logo.jpg`. Copy the original bytes, retain JPEG and verify matching SHA-256 hashes. Display the complete square image with proportional dimensions and `object-fit: contain`; do not crop, recolor, distort, filter, redraw or remove its built-in spacing. Use a linked header placement and footer placement. Because the square artwork has large internal margins, inspect legibility at mobile sizes; a more compact official lockup would have to be supplied by the owner, not manufactured. No logo copy or website branding change has been made in this audit.

Retain the existing serif/sans pairing initially to avoid an unnecessary font change. Reassess against the real logo in visual review; maintain two text families maximum and record font license files if self-hosting. Cream `#F6F1E7`, sage `#DCE4DA` and charcoal `#202522` are proposed supporting colors from the specification. Gold should be decorative on light backgrounds unless measured contrast supports text use.

## Findings in priority order

1. **Launch blocker — requests are not real.** The enrollment success state and 24-hour response promise are unsupported by any saved request.
2. **Launch blocker — admin security is absent.** CMS is publicly reachable and its fetch calls contain no authorization flow. This proves an unprotected frontend, not a confirmed remote database leak: no working backend was available to test.
3. **Launch blocker — persistence/infrastructure missing.** No database, RLS, constraints, notifications, upload processing or server validation is included.
4. **Launch blocker — unverified business content.** Hardcoded testimonials, accreditation/certification claims, prices and New York contact details have no supplied verification. Obtain authentic content or render honest empty states.
5. **High — catalog length bug.** Replace positional course rendering with mapped data and explicit empty/error handling. Test 0, 1, 3, 4 and more than 4 records.
6. **High — API wrapper mishandles empty success.** `apiRequest()` always parses JSON, including documented DELETE 204 responses; this can report failure after successful deletion. API `detail` is assumed to be a string, despite README array examples. Raw server error messages are shown in alerts/panels.
7. **High — workflows incomplete.** Client status select accepts arbitrary transitions; no REJECTED state; bookings and inquiries share one legacy type; selections are not carried into enrollment.
8. **High — accessibility gaps.** Labels often lack associated input IDs; dialogs lack complete semantics/focus handling; focus outlines are suppressed; menu lacks expanded/control state; some icon buttons have no accessible name; no reduced-motion treatment or main landmark.
9. **Medium — content/SEO/performance.** Global-only metadata, no sitemap/robots/canonicals, large client-rendered page modules, images using `fill` without responsive `sizes`, hover-only course links, fixed header offset inconsistencies.
10. **Medium — tooling drift.** Next 15 with ESLint config 16, legacy and flat lint configs coexist, build skips lint, unsupported-looking `next clean` script, unused-looking Gemini/Firebase/form dependencies. Confirm imports and tooling need before removal. pnpm installation reported ignored lifecycle scripts and produced unresolved `allowBuilds` choices; review individually, not blanket-enable.

## Environment and deployment concerns

`lib/api.ts` reads `NEXT_PUBLIC_API_URL`, absent from `.env.example`. The template instead contains example `GEMINI_API_KEY` and `APP_URL` values with AI Studio comments. `DISABLE_HMR` controls watching in Next config. No real credentials were supplied in the reviewed source/template. This is not a scan of the whole PC or proof that no remote secrets exist.

No verified production URL, DNS, TLS, database backups, mail provider, sender domain, admin identity, monitoring, analytics or deployment pipeline exists in this delivery. The remote-image allowlist is limited to picsum.photos and lh3.googleusercontent.com; future Supabase images require a specific project host. The existing standalone output needs host-specific verification.

## Baseline verification

Checks ran against the existing installed preview dependencies. No application source was changed to obtain these results.

| Check | Result |
|---|---|
| TypeScript `tsc --noEmit --incremental false` | PASS, exit 0 |
| ESLint on app/components/lib/hooks | FAIL: 5 errors, 3 warnings; saved evidence in `audit-lint.json` |
| Lint details | CMS effect/set-state error, four unescaped quote errors; one hook dependency warning and two external-font warnings |
| Production `next build` | Exit 0; compilation/type validation/prerender succeeded; lint explicitly skipped |
| Packaging caveat | Isolated audit copy reused dependencies through a Windows junction. Standalone tracing could not create a symlink (EPERM); webpack cache also warned. Deployable standalone artifact is **not verified** |
| Automated tests | No test suite or test script supplied; no passing-test claim |
| Browser | Earlier preview confirmed home and enrollment render. Full responsive, keyboard, auth, database and end-to-end tests remain pending |

The audit build used a separate copy under `work/audit-baseline` so its `.next` output would not overwrite the running preview. Build limitations are recorded rather than bypassed during this approval-gated phase.

## Recommendation and preservation boundaries

Keep Next.js, TypeScript, Tailwind, the shared shell and useful UI behavior. Add same-origin Next.js server routes, Supabase PostgreSQL/Auth/Storage, shared validation, protected admin views and reliable request processing. Avoid a second FastAPI runtime unless the missing backend is supplied and has valuable working behavior.

Replace simulated submission, unsafe API handling, demo content, unauthenticated admin access and fixed catalog positions. Preserve the current review/newsletter concepts for explicit migration rather than silently deleting them. No payments, customer accounts, invented records or speculative multi-artist availability in the initial scope.

See `ARCHITECTURE_PROPOSAL.md`, `DATABASE_DESIGN.md` and `IMPLEMENTATION_PLAN.md` for the approval package.
