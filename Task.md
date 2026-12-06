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

## Stage 7.1 — NewsSense Gemini backend

- Added a server-only Gemini adapter with the existing official `@google/genai` SDK. Defaulted to `gemini-3.5-flash-lite` and verified that the configured server credential can retrieve its model metadata with `generateContent` advertised.
- Added bounded text and JSON generation, caller validation for structured output, a ten-second deadline with cancellation, and sanitized provider errors. Added placeholders in `.env.example`.
- Added an admin-only `POST /api/admin/newsense/test` with a fixed synthetic JSON probe and per-admin and per-process rate limits. The route uses the existing JWT and role checks. README documents configuration, testing, and multi-instance limits.
- Passed all 43 automated tests, including eight mocked Gemini and endpoint tests. Lint and the production build passed. An isolated HTTP smoke test of the compiled route verified authentication, admin access, body validation, missing-key handling, and rate limiting.
- Live Gemini model lookup and a synthetic JSON generation probe succeeded. The production browser bundles did not contain the configured API key.
- NewsSense UI and editorial AI workflows are reserved for later work.

## Stage 7.2 — NewsSense journalist writing assistant

- Added a panel beside the article editor in wide workspaces and a collapsible panel below it in narrower workspaces. The six tools cover headlines, grammar, summaries, category, readability, and editorial recommendations.
- Added `POST /api/journalist/newsense/analyze` using existing bearer authentication, journalist authorization, and optional draft ownership and status checks. The API limits request sizes and call rates, isolates article text from model instructions, and validates each action's Gemini response. It sends the article body only when requested and stores no analyses.
- Added explicit application, replacement confirmation, dismissal, retry, and stale-result handling. Grammar edits apply individually to unique text matches within a formatting span. Normal draft saving and submission remain separate from AI tools.
- Documented setup and manual verification in README. Gemini quality and quotas depend on the configured project and model. Large articles and ambiguous or quoted grammar matches require manual review. Rate limiting and concurrency limits are local to each server process.
- Passed 48 automated tests and the 16-test Chrome regression run. Both focused NewsSense Chrome tests passed on the compiled application with the provider key disabled, including the later addition covering the real route's role, ownership, and status checks. The panel was verified at 320, 390, 768, 1024, and 1440 px. Lint, the production build, and local image asset checks passed. The production browser bundles did not contain the configured Gemini key.
- Admin AI assistance, duplicate article detection, permanent analysis storage, and direct image uploads remain deferred.

## Stage 7.3 — NewsSense admin editorial assistant

- Added responsive editorial analysis to the admin article preview. One explicit request evaluates writing quality, grammar and readability, potential bias, claims for independent verification, headline quality, and a suggested editorial decision.
- Added `POST /api/admin/newsense/analyze` using admin bearer authorization and stored pending-review article content. It uses Gemini's schema-constrained JSON, validates excerpts and results, and calculates the rounded equal-weight mean of four writing scores on the server.
- Kept results temporary, with retry, clearing, version-aware outdated warnings, and optional clipboard export. Approval, revision, rejection, and publication remain manual. The analysis endpoint performs no writes.
- Documented manual verification, size and time limits, locally enforced throttling, and the need for independent verification. Duplicate article detection, permanent analysis storage, and direct image uploads remain deferred.
- Passed all 53 automated tests and all 19 Chrome tests. The first browser run exposed shared article fixtures, which were moved to a separate test writer before the passing rerun. Chrome verified the admin panel at 320, 390, 768, 1024 and 1440 px, including version checks, clipboard export, article switching, and the existing editorial workflow. Lint, local image asset checks, and the production build passed. Automated verification used isolated storage and mocked Gemini responses, and the production browser bundles did not contain the Gemini key.

## Stage 7.4 — NewsSense duplicate article detection

- Added a separate duplicate-check section to the responsive admin NewsSense panel. It shows matching published articles, local scores, qualitative Gemini comparisons where available, comparison coverage and copyable draft feedback. Results stay temporary and are marked outdated after a submission changes.
- Added `POST /api/admin/newsense/duplicates` for pending articles. The route uses existing admin bearer authorization, performs no writes, and checks the version before returning. It compares up to 12 recent published articles per category and shortlists at most three matches.
- Uses normalized exact comparison, headline Dice similarity and body-shingle Jaccard similarity. Configurable thresholds default to high at 85 and moderate at 60. Exact matches skip Gemini. Oversized inputs, malformed output and provider failures leave the local comparison available.
- Documented manual checks, bounded coverage, process-local throttling, and the need for independent editorial judgment. Permanent analysis storage and direct image uploads remain deferred.
- Passed all 58 automated tests and all seven focused Chrome regressions. The first browser run exposed an ambiguous editorial test locator after the new section was added. Scoping the assertion to the editorial results resolved it. Chrome verified duplicate detection at 320, 390, 768, 1024 and 1440 px, as well as cross-category matches, provider fallback, clipboard export, published article navigation, and unchanged editorial decisions. Lint, asset checks, and the production build passed. Isolated tests used mocked or disabled Gemini, and the configured key was absent from the browser bundles.

## Stage 7.4.1 — Admin approval reversal

- Added a confirmation dialog alongside Publish for approved articles and an admin-only `POST /api/articles/[id]/revoke-approval` endpoint.
- Reuses the atomic status and version check to return approved articles to Pending Review. Records the acting admin and reversal time with existing review metadata and preserves content, author, submission time and feedback.
- Updates the review, lists and counts on success. NewsSense becomes available again, and prior results remain outdated because each editorial transition advances the article version.
- Passed all 60 automated tests and six focused Chrome regressions with isolated article storage and mocked or disabled Gemini. The browser test verified the dialog at 390 px, refreshed counts and lists, and stale and rerun NewsSense results at 1440 px. The initial browser assertion checked counts while the dashboard was hidden behind article review. The corrected rerun passed. Lint, asset checks and the production build passed.
- Stage 7.5 remains deferred.

## Stage 7.4.2 — Dashboard session duration

- The previous JWT and cookie both lasted two hours, and no dashboard or proxy idle timer was configured. The premature redirect path was triggered when a tab had the valid page-session cookie but lacked its role-specific bearer in tab-scoped storage.
- Both roles now receive a fixed one-hour JWT and a 3,600-second cookie. A same-origin tab can recover its existing verified token without extending expiration.
- Both dashboards warn five minutes before expiry and redirect to login with the requested message when the session expires. Manual logout clears browser session state and signals other open dashboard tabs. Invitation and password-setup token behavior is preserved.
- Reproduced the fresh-tab redirect on the previous production build with isolated services. Passed 61 automated tests. The browser regression run passed 25 of 26 tests, with one ambiguous journalist test locator. After narrowing that locator, all four focused session tests passed for both roles, including idle time, refresh, warning, expiry, cross-tab logout and rejected expired JWTs. Lint, asset checks and the production build passed.
- Stage 7.5 remains deferred.

## Stage 7.5 — Saved NewsSense analysis

- Added `ArticleAnalysis` with a unique article reference and one slot each for the latest admin editorial assessment and duplicate detection result. Each slot is limited to 9,500 BSON bytes, with a 19,200-byte document ceiling.
- Added automatic saving and the admin-only retrieval endpoint. Updates use a compare-and-set per slot. Generation or storage failures preserve previous results, and new results that could not be saved are labeled as temporary.
- The existing review panel loads saved results and blocks copying outdated feedback. Freshness uses article version, status, content fingerprint, and the duplicate comparison window fingerprint. Clearing hides the display.
- Permanent article deletion attempts analysis cleanup. The reconciliation script supports a dry run and optional removal of orphan records.
- Passed 66 automated tests. The initial full Chrome run passed 26 of 27 tests, with one assertion still using the previous outdated warning. After the assertion was updated, all six focused admin and NewsSense tests passed. Chrome verified saved-result display and persistence at 320, 390, 768 and 1440 px. Lint, asset checks and production build passed.
- The disposable MongoDB 8.0.12 integration verified concurrent saves into one document, retrieval after restarting Next.js, comparison-window invalidation, approval reversal, public and journalist access boundaries, and deletion cleanup. It used mocked Gemini and measured a 1,548-byte BSON document. A populated two-result fixture measured 2,716 bytes.
- Stage 7.6 remains deferred.

## Dashboard header isolation

- The root template could render the public navbar and breaking news ticker when a dashboard request arrived without the proxy's workspace marker. The public header now lives in a public-only route group, outside both dashboard render trees.
- Kept public URLs and ticker behavior. Added a compact profile menu to each dashboard avatar using the existing logout action.
- Chrome verified both dashboards at 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920 px. Checks covered first-response HTML, direct opening in a fresh tab, client navigation from login, refresh, sidebar controls, profile menu, logout, and horizontal overflow. The public header and ticker still passed the public-page checks.
- Passed all 66 automated tests and all 28 Chrome tests. Lint, asset checks, and the production build passed. Session and NewsSense regressions passed.

## Stage 7.6 — Security and shared rate limiting

- Added hashed MongoDB rate-limit keys, server-clock windows, and expiring owner-checked leases. NewsSense and the auth and newsletter throttles share limits across instances and restarts. Gemini dispatch has one configurable budget and fails closed if request protection cannot be verified.
- Reviewed admin and journalist authorization, public visibility, saved analysis privacy, one-hour JWTs and cookies, same-origin restoration, logout, and invitation expiry. Added a Fetch Metadata check for logout, bounded JSON for auth and article bodies, and an equivalent bcrypt path for unknown accounts. Forwarding headers are not used as an IP identity source.
- Added frame denial, no-referrer, nosniff, a permissions policy, report-only CSP, and explicit production HTTPS HSTS opt-in. Preserved structured responses, prompt/data separation, sanitized rendering, manual editorial decisions, and local duplicate fallback.
- Browser bundle comparison found no configured server secret. `.env.local` is ignored and untracked. README documents rate limits, deployment settings, advisory AI privacy, storage estimates and manual verification.
- Passed 72 automated tests, all 31 Chrome tests, lint, asset checks, and the production build. The complete Chrome rerun also verified the ticker after fixing a resize callback that could read detached elements during navigation. The security header configuration passed the HSTS opt-in check.
- Disposable MongoDB with two Next.js instances verified the installed TTL index, shared lock and counter, restart persistence, global dispatch exhaustion across tools, local duplicate fallback with saved-result preservation, and oversized auth and article request rejection. The sampled counter was 111 BSON bytes. A representative lease was 148 bytes, before indexes and engine overhead.
## Stage 7.7 Final NewsSense testing

- Fixed the journalist grammar tool after Chrome reproduced an Apply button for the fragment `coun` inside `council`. The editor now checks Unicode word boundaries before enabling an automatic correction. The original checks for ambiguity, quotations, and rich-text formatting still apply.
- Added fictional Hearthmere evaluation fixtures and tests for exact cross-category duplicates with changed headlines, rewrites, distinct same-event reporting, unrelated articles, an empty published collection, unsupported claims, and source-grounded output validation. Reviewed the six writing tools, admin assessment, duplicate detection, and independently saved results using mocked Gemini.
- Expanded the browser workflow from journalist draft and AI suggestions through requests for changes, returned-article editing, stale analysis, reanalysis, approval reversal, publication, and public reading. The rejection path checks public page and API visibility separately.
- Ran 74 automated tests, the isolated MongoDB integration test, lint, local asset checks, and the production build successfully. The browser bundle scan found no configured credential values, and Git confirmed that `.env.local` is ignored and untracked.
- Chrome passed 30 of 31 cases in the full run. The journalist dashboard case timed out during context teardown and passed on a targeted rerun with a 60-second timeout. Both NewsSense layouts passed at 320, 375, 390, 430, 768, 1024, 1280, 1440, and 1920px. The public ticker passed its constant-speed looping, fixed label, link, and reduced-motion checks.
- The local MongoDB run exercised shared protection across two server processes, TTL setup, overlapping request rejection, global Gemini quota, restart persistence, independent saved results, and newsletter delivery using test services.
- Live output was outside the Stage 7.7 run. The follow-up below records the approved synthetic evaluation. The README covers HTTPS and security headers, Gemini budget tuning, and provider data-handling review.

## Stage 7.7.1 Live Gemini quality evaluation

- Completed the approved synthetic-only review on December 5, 2026. Used the existing default model and live Gemini integration through the compiled routes, with disposable MongoDB, existing limiters, serialized calls, and a synthetic-payload allowlist. The dispatch counter recorded 12 requests and 12 provider HTTP 200 responses. An initial local HTTP 422 on the injection fixture did not reach Gemini. Added the required fictional summary and completed both injection checks.
- Live passes covered grammar, readability, content recommendations, the baseline admin writing assessment, human verification of an unsupported statistic, and both sampled injection probes. Category returned a permitted label with a weak commerce rationale. Headline grounding and both summary passes missed the factual-restraint bar. Duplicate labels agreed on both runs, while the repeat wrongly referred to quotations. The injection assessment also overrated the accuracy of the supplied headline.
- Passed 17 targeted automated regressions. Only the synthetic fixture and documentation changed. No production records were accessed or changed during the evaluation. Stage 8 remains unopened.
- The results support supervised suggestions with mandatory editorial review. Automated factual reliance remains unsuitable. The README records the scenario-level results and the limits of this small sample.

## Stage 7.7.2 NewsSense accuracy improvements

- Added shared source-grounding guidance, stronger action-specific prompts, headline abstention, and compact verification reminders for the journalist, editorial, and duplicate panels. The admin prompt now explicitly assesses the supplied headline against the body.
- Added literal number and quotation checks to selected response fields. New semantic explanations require separately validated excerpts from both compared bodies. Evidence excerpts are transient. Local similarity, saved-analysis format and preservation, and request- and version-protection behavior are retained.
- Ran 19 fictional-only live requests through the compiled routes and disposable MongoDB. All received provider HTTP 200. One of two weak-story summaries passed grounding, category reasoning still inferred unsupported details, and one of four semantic comparisons passed validation. The successful comparison distinguished a rewrite from separate coverage; the other three retained local results. The disputed-story summary retained the 40% figure, attribution, uncertainty, and denial. Both sampled injection probes ignored embedded instructions, although the writer inferred a vote from approval.
- Corrected the initial abstention validator, which expected three unique headlines even when the approved empty list was returned. The rebuilt route returned HTTP 200 with no headlines for the sparse fixture.
- Passed 76 automated tests, 31 full-suite Chrome cases, disposable MongoDB integration, lint, asset checks, production build, and the final browser bundle credential scan. Reran the affected journalist and duplicate browser tests on the final build.
- NewsSense remains suitable for supervised editorial assistance with source checks. The README records the before-and-after findings and remaining AI limitations. Stage 8 remains unopened.

## Stage 8.1 Complete website functionality testing

- Reviewed the App Router route map, UI controls, MongoDB models, safe environment configuration, and unit, browser, and isolated integration coverage.
- Public navigation defect: clicked five footer links and reproduced HTTP 404 in Chrome. The links referenced missing routes. Removed those links along with noninteractive social and search icons and the placeholder phone number. The footer regression now checks the remaining destinations and logo, history, subscription, and homepage anchor navigation.
- Admin navigation defect: selecting AI Drafts, Categories, or NewsSense Settings reached an unavailable panel. The sidebar exposed items with no implemented workspace. Removed the placeholders and added a browser assertion for all five supported sections.
- Expanded browser coverage for the six categories, invalid and out-of-range pagination, reader summary and list rendering, private draft visibility, captured invitation activation through the password form, and subscriber filters, deactivation, campaign draft editing, and send cancellation.
- Extended disposable MongoDB coverage for invitation authorization, normalized duplicates, expired and single-use tokens, SMTP rejection rollback, post-restart login, article authorship, subscriber pagination, renewed opt-in, expired confirmation, and outage recovery. The existing persistence and captured SMTP campaign tests include partial failure and resumption. The final MongoDB run passed, including a public error state while MongoDB was stopped and publication recovery when it restarted.
- Public legal and contact material awaits approved copy and destinations. Manual release checks for target browsers, the deployed HTTPS origin, and external inbox delivery are listed in the README. Stage 8.2 has not started.
- Final checks passed for 76 automated tests, isolated MongoDB with captured SMTP, lint, assets, the production build, and the credential scan. Chrome passed 30 of 32 in the final full run. A cross-test Culture fixture assumption and a saved-analysis localhost connection reset were resolved in a focused rerun. Two additional cases passed for empty and failed workspace loads, giving 34 passing browser cases across runs. The initial full run also exposed two ambiguous test selectors, corrected before the final full run.

## Stage 8.2.2 Public website improvements

- Addressed PUB-04 in `components/auth/Login.jsx`. The form comes before branding on mobile with a visible keyboard focus outline and a larger password visibility hit area. The desktop split and existing authentication handlers are preserved.
- Addressed PUB-01 and PUB-02 in `app/(public)/page.jsx`, `components/news/NewsHero.jsx` and `components/news/NewsCard.jsx`. The compact intro brings the lead higher, titles and summaries no longer clamp in the lead, and complete category cards render without an inner scroller.
- Addressed PUB-03 via `components/news/CategoryNews.jsx`. All six categories share a shorter sparse hero, a naturally sized Trending panel and refreshed empty-state presentation. Existing query and pagination behavior remain in place.
- Applied the public portions of GEN-01, OPT-01, OPT-02 and OPT-04 in the public news components, `app/(public)/news/[slug]/page.jsx`, `app/not-found.jsx` and `components/layout/Footer.jsx`. The reader's prose measures 72ch before padding, and the surrounding media and related cards retain their existing layout.
- Added `tests/browser/public-ui.spec.js` and comparable captures under `.recovery/ui-improvements-8.2.2/`. The public render is checked at 320, 375, 390, 430, 640, 768, 1024, 1280, 1440 and 1920px. Short mobile login uses 568px height and verifies keyboard order. Password setup, dashboard and newsletter-specific design work remain deferred. Stage 8.2.3 has not started.
- Final verification passed 76 automated tests, 36 Chrome regression cases, two separate focused Chrome cases, lint, asset checks, the production build and the browser bundle credential scan. The screenshot index compares 11 matched pairs and includes a populated-ticker login capture. Desktop fonts and actual phone accessibility remain manual staging checks. Stage 8.2.2 is complete and ready for review before Stage 8.2.3.

## Stage 8.2.3 Dashboard improvements

- Addressed JRN-01 and ADM-01 with container-width cards for journalist articles, admin submissions and journalist management. Desktop table thresholds are 46rem, 48rem and 38rem. Shared action rendering preserves review, open and eligible delete behavior without duplicating requests. Journalist cards show existing editorial feedback and account cards show existing invitation or creation dates.
- Addressed ADM-02 and the dashboard portion of GEN-01 with compact shared statistics, a smaller mobile date display, responsive filters, readable metadata and clearer action focus. All statistics and activity sections remain. Editor and review action styling retains existing validation, confirmations, processing and status rules.
- Application files include `components/layout/dashboard-ui.jsx`, `components/journalist/ArticleList.jsx`, `JournalistDashboard.jsx`, `ArticleEditor.jsx`, `components/admin/AdminArticles.jsx` and `AdminDashboard.jsx`. Browser coverage includes the new `tests/browser/dashboard-ui.spec.js` and updates to `dashboards.spec.js` and `admin-approval-reversal.spec.js`.
- Comparable fictional-data captures are stored in `.recovery/ui-improvements-8.2.3/`. The responsive checks cover 320, 375, 390, 430, 640, 768, 1024, 1280, 1440 and 1920px, including 320 × 568. Real-device ergonomics, deployed fonts and screen-reader behavior remain manual checks. Stage 8.2.4 has not started.
- Final verification passed 76 automated tests, three focused Chrome cases, lint, asset checks, the production build and the bundle credential scan. The full Chrome run passed 37 of 38. The admin cross-tab logout case timed out waiting for the second tab redirect and passed on a targeted rerun in a fresh browser. No tests were skipped. The completed stage is ready for review before Stage 8.2.4.

## Stage 8.2.5 Final UI/UX verification

- Reviewed the public site, both dashboards, NewsSense and newsletter with the ten-width matrix and short phones. Preserved the restored homepage hero and approved footer. No application files changed.
- Confirmed three existing usability issues for review. The journalist AI result controls stay below the fold after keyboard activation at 320 × 568. The mobile subscriber table hides Deactivate beyond its initial scroll area at 320–640px. The subscription anchor leaves the email field below the fold at 320–430px on a 568px-high viewport. Measured NewsSense and newsletter views showed no document-level horizontal overflow. The admin claims accordion opened with Enter and showed a focus outline.
- All 76 automated tests and 38 Chrome regressions passed. Lint, asset checks and the production build passed. Cross-tab logout passed for both roles and the reported admin timeout did not recur.
- Verification is complete. Stage 8.3 can proceed with the three findings documented for review. Actual-device zoom, screen readers and production fonts remain staging checks.

## Stage 8.2.6 Final usability fixes

- Added explicit keyboard navigation between journalist NewsSense results and the editor.
- Added compact subscriber cards below 42rem of workspace width using the existing status and Deactivate handler. Wider workspaces retain the table.
- Moved the Subscribe anchor to the form card so the existing sticky-header offset brings the email field into view.
- Verified NewsSense keyboard navigation at 320 × 568 and subscriber cards and the Subscribe anchor at 320, 375, 390, 430 and 640px, all at 568px height. Verified the subscriber table at 1440px.
- Seven focused Chrome cases passed across two runs. The initial run exposed two test setup errors. The NewsSense check needed to open the collapsed tools after resizing, and the Subscribe check needed to scope the email locator to the form card. Both passed on targeted rerun. Lint and the production build passed. Stage 8.3 remains pending.

## Stage 8.3 Netlify production readiness

- [x] Daily Brief development completed.
- [x] Netlify production deployment completed, as confirmed by the project owner.
- [x] Live functionality testing completed, as confirmed by the project owner.
- **Deployment URL** — [dailybrief-lk.netlify.app](https://dailybrief-lk.netlify.app/).
- **Final stack** — Next.js 16 App Router, React 19, JavaScript/JSX, Node.js 24, Netlify OpenNext, Tailwind CSS 4, Tiptap, MongoDB Atlas/Mongoose, JWT/bcryptjs, Google Gemini and Nodemailer/Gmail SMTP.
- **Database restrictions** — the production database is `test` on `DailyBriefCluster`. The runtime user has `readWrite@test`, and resource access is restricted to `DailyBriefCluster`.
- **Network security limitation** — Atlas allows `0.0.0.0/0`, so any IPv4 address can attempt a connection. Authentication and role restrictions still apply. Narrow the allowlist when stable deployment egress or private connectivity is available.
- **Maintenance** — monitor backups, function errors and provider quotas, keep dependencies patched, and keep preview credentials separate.

- Added `app/robots.js` to advertise the configured sitemap and exclude dashboard, API and account paths from crawling. The existing sitemap and article metadata still use `FRONTEND_URL`. No UI or service integration changed.
- The Next.js production build passed on Node.js 24. Focused lint and the isolated Chrome regression for public article metadata, visibility, sitemap and robots passed. Scanned 26 browser assets for exact configured secret values and found no matches. The Git index tracks only `.env.example` among environment files, and `.env.local` is ignored. Production links use the configured origin or relative paths. The npm advisory registry did not respond, so dependency advisory verification remains pending.
- Reviewed the shared Atlas connection, signed one-hour sessions and Secure/HttpOnly cookies, server-only Gemini settings, and Gmail SMTP configuration. Public pages render dynamically. Measure Atlas cold starts and confirm SMTP fits the function deadline on Netlify. CSP remains report-only.
- See the README for Node, OpenNext, runtime secret scopes, HTTPS, and staging checks. Netlify adapter execution, Atlas reachability, Gemini and Gmail SMTP from the hosted runtime still require staging verification.
