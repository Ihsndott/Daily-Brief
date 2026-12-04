# Daily Brief migration checklist

## Stage 2 — article backend
- [x] Inspect existing App Router handlers, cached MongoDB connection, User schema, JWT/role utilities and isolated test patterns.
- [x] Add Article schema with validated editorial fields, six lifecycle statuses, timestamps, User reference and query/unique indexes.
- [x] Add strict body/query validation, stable generated slugs, explicit response projections and no-store JSON responses.
- [x] Implement create/list/detail/update/delete/submit endpoints with existing JWT verification.
- [x] Enforce public published-only reads, journalist ownership and editable-state restrictions, admin content management, and atomic workflow/ownership predicates.
- [x] Block mass assignment and all direct workflow/feedback/timestamp updates; leave approval/publishing actions for Stage 4.
- [x] Test using isolated doubles and disconnected asynchronous Mongoose validation; final run 22/22 tests passes (14 article tests plus 8 existing auth tests, 5.6s). No production connections made.
- [x] Run lint (no warnings/errors), production build (new article routes compiled successfully), existing asset checks, and 8/8 compiled-route/Chrome tests (31.8s). Article HTTP test uses an explicit in-memory Article adapter; existing public UI/auth/dashboard regressions pass.
- [x] Document API contracts, limits, response formats, status codes, authorization, schema/index initialization and Stage 3 integration in README.
- [x] Stage 3 journalist editor and dashboard integration completed below.

### Stage 2 outcome
- Complete: Article model, validation/query utilities, isolated article handler factory, server-only dependency wiring and three App Router files implementing six operations.
- Only active/approved journalists create and submit. Owned drafts/changes_requested are editable/deletable; admins manage editorial content/deletion. Public reads return only published content; private records are hidden with 404. Existing JWT verification is reused unchanged.
- Status/author/feedback/timestamps/IDs cannot be assigned through create/PATCH. Stage 4 approval/rejection/feedback/publication actions are deliberately absent, including for admins.
- Atomic ownership/status predicates prevent edits/deletion after submission; submission also detects changed updatedAt. Slug uniqueness is enforced by the declared unique index; collisions return 409.
- Verification uses disconnected real-schema validation, JWT verification, in-memory storage and captured mail only. No production article/user data was read or modified; no email, deployment or push occurred. No dependency changes or UI/source-asset changes were needed.
- Production index initialization/real MongoDB persistence were not exercised in Stage 2; schema/index definitions and handler contracts are tested through doubles. This is the verification limit, not a claimed live-database test.
- Stage 3 readiness: create/list/detail/PATCH/delete/submit contracts are documented and verified. Editor implementation remains future work; Stage 4 admin workflow actions and wiring public pages to stored articles also remain future work.

## Inventory and planning
- [x] Inventory React Router routes, shared components, public assets, dependencies, API routes, User schema, and authentication middleware.
- [x] Review admin/journalist dashboard state, invitation/password setup, JWT expiry and role checks.
- [x] Identify existing limitations: static news, sample editorial dashboards, absent newsletter backend and informational pages, no article editor.
- [x] Identify migration hazards: inconsistent filename case, browser storage, client event handlers, hardcoded API origin, fonts, invitation sender variable mismatch.
- [x] Inventory environment names: PORT, MONGO_URI, JWT_SECRET, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD, EMAIL_USER, EMAIL_PASSWORD, FRONTEND_URL. Values will be copied without printing.
- [x] Inspect neighboring AK-Kiosk root structure, package configuration and database/auth utility organization as an architectural reference.
- [x] Create .recovery/daily-brief-original.zip plus SHA-256 inventory and byte-verified source recovery copy (70 original files; credentials remain ignored).

## Frontend
- [x] Create root Next.js App Router configuration, Tailwind 4 PostCSS integration, metadata and original fonts.
- [x] Preserve homepage, six categories, shared layout, news cards, ticker, footer, images and interactions.
- [x] Replace React Router with Next.js links/navigation, preserve legacy URL redirects.
- [x] Migrate login, subscription, password setup and both dashboards; use client boundaries only for interactive components.
- [x] Verify protected dashboard role routing, unauthenticated redirects, wrong-role redirects, and cookie/storage logout with browser tests.

## Backend
- [x] Create cached MongoDB connection and hot-reload-safe User model without collection/schema changes.
- [x] Migrate login, list journalists, invitations and password setup to route handlers.
- [x] Preserve bearer JWT verification, role/active/approved checks, hashing, token expiry and response structures. Add HttpOnly JWT cookie for server dashboard guards and atomic single-use invitation consumption.
- [x] Preserve Nodemailer configuration and correct undefined SMTP_EMAIL sender by falling back to EMAIL_USER; never send real email during verification.
- [x] Preserve admin bootstrap/email diagnostics as explicit manual scripts (not run).

## Verification
- [x] Install dependencies and lock root package versions (Next 16.4.6, React 19, original backend libraries, Tailwind 4; Playwright is development-only).
- [x] Run lint and production build; initial checks pass. Final repeat follows browser fixes and cleanup.
- [x] Eight API tests pass with in-memory DB and fake mail, including expired/single-use/concurrent tokens, denied roles, login validation, rollback, and safe errors.
- [x] MongoDB read-only ping succeeds with network permission; no user records read or modified.
- [x] Verify every public/legacy route, dashboards, API errors and image paths in real Chrome. Root npm run dev starts successfully; 48 HTTP checks pass against it, including exact asset-byte hashes, query/host-preserving legacy redirects, auth guards and API validation.
- [x] Seven browser tests pass in Chrome (29.6s): 10 public pages at 1440px/390px, images, hydration, overflow, mobile nav and scroll interaction, legacy redirects, safe API errors, login errors, newsletter unavailable state, password validation, admin and journalist workflows. Screenshots saved privately under .recovery/verification/ and visually inspected.

## Cleanup and documentation
- [x] Document setup, environment, routes, authentication, limitations, recovery and checks in README.
- [x] Compare all 70 original files against replacement mappings, source recovery hashes and verified ZIP before cleanup. All original asset bytes are preserved; no unique original files omitted. Secret values unchanged; only the local invitation port adapted.
- [x] Retire original frontend/backend after replacement and recovery checks pass. Remove obsolete source/toolchains/dependency directories, stop old Vite/nodemon processes and move Windows-locked empty directory shells under ignored recovery. Neither frontend nor backend remains at the application root.
- [x] Record remaining limitations and pending checks honestly.

## Constraints
Local migration only: no deployment, push, real test emails, production account writes, new publishing/AI features or redesign. Follow AK Kiosk's root architecture while preserving Daily Brief's Tailwind 4 and JWT behavior. Original source remains until replacement checks pass.

## Verification findings and fixes
- Fixed pre-existing Business/NewsCard filename case mismatch.
- Replaced 71 pre-existing missing image references with existing category images; original asset bytes preserved. Mapping: .recovery/missing-assets.json.
- Preserve original environment in recovery. The copied local Vite FRONTEND_URL origin is adapted from port 5173 to Next's port 3000 only; production origins are unchanged.
- Added functional responsive navbar toggle using existing visual styling; original desktop menu had no working mobile equivalent.
- Browser checks exposed case-insensitive Next config redirects looping on lowercase URLs; moved exact legacy matching to proxy.js.
- Browser checks exposed Next internal localhost versus incoming browser host during logout; validate the incoming Host instead.
- All seven browser tests pass, including admin invitation/password setup and reuse rejection against in-memory DB/captured mail adapters. No test imports production service adapters.
- Render dashboard dates/time and footer years from server-provided values in Asia/Colombo to avoid host/browser timezone hydration differences.
- Keep ESLint 9.39.5 because the current Next lint plugins' peer ranges do not support ESLint 10. npm emits an ESLint 9 deprecation notice; lint itself passes. No forced peer overrides retained.

## Results and remaining work
- API tests: 8/8 pass, with no live DB/email adapters.
- Browser tests: 7/7 pass (final full run 33.7s), including desktop/mobile pages and both authenticated dashboards. No application JS/hydration console errors observed. Original external font requests can fall back independently of application errors.
- Root development startup and HTTP smoke checks: 48/48 pass.
- MongoDB: real read-only ping passes; schema, collection and credentials retained. No production records read or written.
- No live email was sent; no production login, account creation or modification was performed. Real delivery and production-user acceptance testing remain manual checks.
- Existing limitations retained: static news and sample dashboard content; editor/publishing/AI features absent; newsletter backend absent (explicit 501); informational footer pages absent; original external font and JPEG XL browser-compatibility limitations.
- ESLint 9 dependency deprecation is a tooling limitation pending compatible Next lint-plugin upgrades.
- Final post-cleanup checks: npm run lint passes without errors/warnings; npm test passes 8/8; npm run check:assets passes; npm run build passes with all public pages prerendered and protected/API routes dynamic. Original frontend/backend dependencies are no longer present to mask import errors.
- Root has one active package.json and package-lock.json, no frontend/backend/src directories, no Vite/Express/React Router runtime dependencies, and no hardcoded localhost:5000 API origins.
- Next dev generated the standard AGENTS.md guidance file; retained and its relevant installed-version documentation reviewed.
- Final post-cleanup npm run start succeeds; 48/48 production HTTP checks pass. The same 48 checks also passed against npm run dev. Test servers are stopped after verification.
- Migration implementation and cleanup are complete. Remaining manual acceptance checks are real production-user login and real email delivery (intentionally not exercised); remaining product/tooling limitations are listed above and in README.

## Login API investigation

- The CLI ping and the login route call the same MongoDB connector and apply the same DNS override and driver options. Node's CLI env-file loader and Next.js's development env loader resolved the same local MongoDB URI and JWT secret. The URI has no explicit database path and neither caller overrides the driver's database selection.
- The live login route returned HTTP 500 when the MongoDB driver reported `querySrv ECONNREFUSED`. Connection setup failed before the user query. The system resolver also refused SRV and TXT requests during a direct probe, while the configured Google resolvers answered. The Atlas ping passed on network-enabled runs, so a successful ping in another process did not rule out the API failure.
- The MongoDB connector now retries a refused SRV or TXT query once after 500 ms. Concurrent callers share the pending connection and retry, and a failed pending connection is cleared for the next request. The API logs the login stage and allowlisted error details while retaining the generic client error.
- Verification passed for the read-only Atlas ping, all 22 API tests (including 8 auth tests), the production build, and simulated DNS retry and cache recovery. Synthetic production login reached HTTP 401 on two requests in a fresh process. A separate cold start still returned HTTP 500 when DNS refused the query through the retry. Persistent resolver failures require a working DNS path from the dev host. No real account was used and no user records were written.

## Persistent Atlas DNS follow-up

- Three rounds of direct checks returned `ECONNREFUSED` for SRV and TXT through the Windows default resolver. Google and Cloudflare answered both queries in all three rounds and agreed on the three Atlas members and TXT options. Windows hostname lookup resolved all three member names.
- In a controlled comparison of fresh Next.js production processes, the original SRV URI returned HTTP 500 with `querySrv ECONNREFUSED` on all three runs despite the Google override and retry. The standard URI returned the expected HTTP 401 on all three runs using a synthetic account lookup. The failing dependency was SRV discovery in the login process.
- Switched only the local `MONGO_URI` to the verified standard Atlas seed list with TLS, replica-set and authentication-source options. Preserved the existing credentials, database selection, and URI options. The connector uses the DNS override only with SRV URIs and no longer adds its own DNS retry.
- The saved configuration passed the read-only Atlas ping. The development login probe and the first login request in each of three fresh production processes returned the expected 401 with no session cookie. All 22 API tests passed and the production build succeeded. No real login was attempted and no account records were modified.

## Stage 3 — journalist editor

- Replaced journalist dashboard sample data with seven owner-scoped counts, recent articles and revision feedback. Connected the existing sidebar to article creation and filtered article lists.
- Added the Tiptap editor with article metadata, formatting, undo and redo, links and word count. The API sanitizes HTML on write and detail reads and validates visible content length. The editor supports existing image paths and external image URLs with browser preview, load validation and attribution.
- Wired draft creation and updates, detail loading, owned article search and filters, pagination, deletion confirmation and submission confirmation. Repeated draft creates with the same key resolve to one stored article. The UI follows backend editing restrictions and redirects expired sessions to login.
- Verified 24 API tests, 9 Chrome tests, 48 HTTP smoke checks, lint, the production build, and local image assets. Chrome covered the editor toolbar, image preview, recovery after a lost save response, ownership, list filters and pagination, read-only submission, expired sessions, and the existing admin and public pages.
- The isolated MongoDB Community Server 8.0.12 test passed against compiled Next.js routes. It confirmed concurrent draft creation persists one record, updates survive an app restart, and submission persists the status and timestamp. The test used a temporary loopback-only database. Production records were not touched.
- The dependency audit reported advisories in the existing ESLint toolchain. The new editor and sanitization dependencies did not appear in that report.
- Stage 4 editorial actions are recorded below. Direct image upload and storage provider setup remain pending. NewsSense and newsletter work remain outside the editorial workflow.

## Stage 4 — admin article review and approval

- Connected the admin overview to live article counts, recent submissions ordered by submission date, and recent article updates. News Submissions and Published News provide title search, category/status/journalist filters, pagination, and a sanitized article preview with author information and image attribution.
- Added admin-only `POST /api/articles/[id]/approve`, `/request-changes`, `/reject`, and `/publish`. Conditional updates require the source status and reviewed version. All review decisions record reviewer and time. Changes and rejection require feedback, and publication records its own timestamp after explicit confirmation.
- Journalists see the latest feedback and rejection reason, can revise and resubmit returned articles, and see approved, published, and rejected records in read-only mode. Generic updates protect all workflow and reviewer fields. Public endpoints expose published articles while keeping reviewer details and feedback private.
- Passed 27 API tests, 10 Chrome tests, 48 HTTP smoke checks, lint, local asset checks, and the production build. Browser coverage includes the editorial lifecycle, rejection feedback, status counts, preview, filters, pagination, mobile admin navigation, journalist invitations, login, and public news pages.
- The real MongoDB Community Server 8.0.12 test passed in a disposable loopback database. It confirmed revision and resubmission, stale and concurrent approval handling, persisted reviewer and publication timestamps, and public retrieval after a Next.js restart. All test writes were confined to isolated storage.
- Stage 5 public news integration is described below. Direct image upload and Cloudinary integration remain deferred. The article record stores the latest non-empty feedback and latest review metadata, without a per-decision history.

## Stage 5 — dynamic public news

- Connected the homepage, all six category pages, the breaking-news ticker, and the new `/news/[slug]` reader to a shared published-only data layer. Anonymous APIs use the same visibility and public projection. The frontend fetches directly from MongoDB through the existing connection, in publication order.
- Preserved the public shell, category headings, lead and sidebar layouts, article cards, and newsletter teaser. The homepage uses recent publications for the lead, featured, latest and highlights sections, with one latest entry per available category. Category pages use the category's latest article as lead, the next five as trending, and six per page in the grid. Category tickers also stay within the selected category. This checkout had no Market Snapshot section or market data integration to carry forward.
- The reader serves sanitized rich text, author display name, publication date, featured image and attribution, same-category related articles, and HTTP 404 for invalid or unpublished slugs. Public pages have loading, empty and outage states. Images use fixed-size boxes and a neutral fallback for missing or broken sources.
- Public news and the sitemap render at request time. Matching queries share results within a render, with no cross-request HTML cache to invalidate when publishing. Indexes cover publication order and sitemap scanning.
- Article SEO includes canonicals, social previews, publication and modification dates, and NewsArticle structured data. The sitemap includes the public categories and published stories, up to its single-file limit of 50,000 entries. Set the existing `FRONTEND_URL` to the public HTTPS origin in production.
- Passed 28 API tests, 11 Chrome tests, 48 HTTP smoke checks, three simulated outage checks, lint, local asset checks, and the production build. Chrome verified public ordering, category pagination and isolation, the reader and related news, broken-image fallback, ticker links, SEO, sitemap visibility, mobile and desktop layouts, and the existing dashboard, login and invitation flows.
- The real MongoDB Community Server 8.0.12 test passed in a disposable loopback database. It covered an empty site, approval remaining private, publication appearing immediately on the homepage and correct category, the article reader and sitemap, and persistence after restarting Next.js. All database writes were isolated test writes.
- Stage 6 newsletter functionality is documented below. Direct image uploads, Cloudinary, and NewsSense remain deferred. Featured, trending, and ticker selections are based on recency.

## Stage 6 — newsletter subscriptions and campaigns

- Connected the public subscription page, homepage form, and footer form. Added double opt-in, hashed 24-hour confirmation tokens, persistent signup cooldowns, confirmation and unsubscribe pages, and resubscription through renewed consent.
- Added Subscriber and NewsletterCampaign models. The admin Newsletter workspace shows subscriber and campaign statistics, searchable and filterable paginated lists, deactivation, a composer, published-story selection, preview, test email, and delivery outcomes.
- Added public POST actions under `/api/newsletter` for signup, confirmation, and unsubscribe. Admin routes under `/api/admin/newsletter` provide stats, subscriber list and deactivation, campaign list/create/detail/update, test, and send.
- Campaigns use the existing SMTP account with a bounded per-recipient workflow. A campaign accepts at most 25 eligible subscribers. MongoDB stores delivery attempts before SMTP, guards concurrent sends with an atomic lease, and supports resuming queued work. Uncertain outcomes are recorded and excluded from retries. Recipient status and preferences are checked before each send. HTML is sanitized, subjects and requests are size limited, and admin routes use existing bearer authorization.
- Production uses the public HTTPS origin, a stable newsletter secret, a host with sufficient request time, and SMTP provider limits. The per-process rate limits and bounded send workflow target small lists. Larger delivery needs a shared limiter and durable job queue. Sender inbox placement and bounce handling are out of scope.
- Passed 35 API and model tests, 12 Chrome tests, 48 HTTP smoke checks, lint, local asset checks, and the production build. Chrome exercised all three signup forms, confirmation and unsubscribe buttons, subscriber management, saved campaign previews, the labeled test email, individual delivery, and the existing invitation, editorial, and public news flows.
- The disposable MongoDB Community Server 8.0.12 integration passed with captured SMTP. It verified concurrent signup deduplication, subscriber persistence after restart, campaign resumption after another restart, a partial send failure, and unsubscribe state. All writes and email captures used isolated test data.
- Stage 7 remains NewsSense AI integration. Direct image uploads and Cloudinary are deferred.

## Public navigation and breaking-news responsiveness

- Combined the public navbar and breaking-news ticker in one sticky header. The header measures its height for in-page links. The mobile menu layers above the ticker and page content, and the admin and journalist dashboards keep their own headers.
- Kept the Daily Brief design and added a compact menu below 1280 px with every navigation destination and account action. Current-page links are marked, and the menu closes on selection or Escape.
- Kept headlines clickable in a separate ticker viewport alongside the fixed label. Animation follows the overflow width, pauses on hover, and gives way to horizontal scrolling for keyboard navigation and reduced-motion preferences. Empty feeds leave the navbar sticky.
- The Chrome suite passed 14 tests. The responsive test covered the homepage, category listing, article reader, and subscription page at 320, 375, 390, 430, 768, 1024, 1280, 1440, and 1920 px. It checked scroll position, overflow, active links, menu layering, long headlines, reduced motion, and the public header's absence from both dashboards. Lint and the production build passed.
- A follow-up check found that Next.js could attempt the ticker's Latest News jump before the streamed section was ready. The shared header now aligns the fragment once its target renders. Both focused Chrome tests passed on the final build, including the visible heading below the sticky header. Final lint passed.
