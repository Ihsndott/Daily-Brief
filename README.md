# Daily Brief

## Developer
Developed by Fathima Ihsana

Daily Brief is a news portal covering Sri Lanka and international affairs. It is a single full-stack **Next.js App Router application**, migrated from the original Vite/React frontend and Express API. The existing page designs, content, Tailwind classes, icons, images and account workflows are retained.

## Stack

- Next.js 16, React 19, JavaScript/JSX (no TypeScript application code).
- Tailwind CSS 4 through the PostCSS plugin; Font Awesome icons.
- MongoDB Atlas and Mongoose, JWT (`jsonwebtoken`), bcryptjs.
- Nodemailer with the original Gmail transport.
- ESLint and Playwright for development checks.

## Structure

```text
app/
  api/auth/{login,logout,session}/route.js
  api/journalists/route.js
  api/journalists/{invite,set-password}/route.js
  api/articles/route.js
  api/articles/[id]/route.js
  api/articles/[id]/submit/route.js
  api/newsletter/subscribe/route.js
  admin/{layout.jsx,dashboard/page.jsx}
  journalist/{layout.jsx,dashboard/page.jsx}
  login/  set-password/  subscribe/
  politics/  business/  technology/  world/  culture/  sports/
  page.jsx  layout.jsx  globals.css  not-found.jsx
components/
  layout/       # Navbar and footer
  news/         # Cards and breaking-news ticker
  auth/         # Login and password setup
  admin/        # Original admin dashboard
  journalist/   # Original journalist dashboard
lib/            # Cached DB connection, auth, email, API logic and server wiring
models/         # Original User schema and new Article schema
public/images/  # Original assets
scripts/        # Asset checks and explicit database/account/email maintenance
tests/          # Mocked API and browser tests
proxy.js        # Exact legacy URL redirects
Task.md         # Migration checklist and verification record
```

No separate frontend/backend servers are required. `context/` and `hooks/` are omitted because the migrated application does not need shared providers or custom hooks.

## Installation and development

Use Node.js **22 or later** (Node 24 was used for verification). Maintenance scripts use Node's native `--env-file` support.

```bash
npm install
```

For a fresh checkout, copy `.env.example` to `.env.local` and fill in the existing credentials. In this migrated workspace, `.env.local` has already been created from the original backend environment. Do not replace it with placeholders.

```bash
npm run dev
```

Open **http://localhost:3000**. On Windows PowerShell installations that block `npm.ps1`, use `npm.cmd` in place of `npm`.

```bash
npm run lint
npm test
npm run check:assets
npm run test:smoke     # With npm run dev/start already serving port 3000
npm run build
npm run start
```

## Environment

All configuration is server-only. No secrets use `NEXT_PUBLIC_`.

| Variable | Purpose |
| --- | --- |
| `MONGO_URI` | MongoDB Atlas connection URI with the existing database selection. Use Atlas's standard connection string if SRV or TXT lookups fail. |
| `JWT_SECRET` | Existing JWT signing secret; preserve it for token compatibility |
| `EMAIL_USER`, `EMAIL_PASSWORD` | Existing Gmail account and app password |
| `NEWSLETTER_TOKEN_SECRET` | Optional independent secret for newsletter unsubscribe links. Set a stable random value before production subscriptions. When empty, the newsletter uses the existing JWT secret with a newsletter-specific signing context. |
| `SMTP_EMAIL` | Optional sender override, falling back to `EMAIL_USER` |
| `FRONTEND_URL` | Public origin for invitation links, article canonical and social URLs, and the sitemap. Set the public HTTPS origin in production. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used only by the manual admin bootstrap script |

Original environment values are retained in the ignored recovery copy/archive. Only a local Vite invitation origin on port 5173 is adapted to port 3000; production origins are preserved. If using another port, also update `FRONTEND_URL`. The old `PORT` value is retained, but Next loads its CLI port before `.env.local`; use `npm run dev -- --port 3000` to set it explicitly. Keep `.env.local` and `.recovery/` private and out of source control.

The DB utility caches the connection across development reloads and clears failed connection attempts so later requests can reconnect. Standard URIs use the configured Atlas member hostnames and the system hostname resolver. The Google DNS override applies only to SRV URIs. `models/User.js` reuses an existing Mongoose model to support hot reloads.

## Routes and features

- `/`: homepage with featured and latest published news and newsletter signup.
- `/politics`, `/business`, `/technology`, `/world`, `/culture`, `/sports`: original category layouts and content.
- `/login`: shared admin/journalist login.
- `/admin/dashboard`: admin statistics and editorial demonstration, connected journalist listing and invitations.
- `/journalist/dashboard`: journalist article editor, status counts, editorial feedback, and searchable article lists.
- `/news/[slug]`: published article reader with formatted body, author, image attribution, and related news.
- `/sitemap.xml`: homepage, public categories, and published article URLs.
- `/set-password?token=...`: invited journalist password setup.
- `/subscribe`: newsletter signup with category and frequency preferences.
- `/newsletter/confirm` and `/newsletter/unsubscribe`: email-link pages with explicit confirmation actions.
- Original uppercase category URLs, `/JournalistLogin`, and `/journalist-login` redirect to the canonical routes; query parameters are retained.

The shared navbar, ticker and footer wrap the same routes as before. The navbar now exposes the original category links through a mobile toggle. Every original asset is copied unchanged. The original pages referenced 71 category images that were absent from the project: those references now reuse the existing category imagery. The replacement mapping is retained in `.recovery/missing-assets.json`.

## Authentication and roles

Login verifies bcrypt hashes and active-account status. Unapproved journalists cannot log in. JWT payloads retain `userId` and `role`, HS256 signing and a two-hour expiry. The response still contains `{ message, token, user }`; the UI retains the original role-specific `sessionStorage` keys and bearer headers.

Login also sets an HttpOnly, SameSite=Lax session cookie (Secure in production). Server layouts verify that JWT, reload the user's current active/approved status, and enforce the dashboard role before returning private page content. Opening the other role's dashboard redirects to the user's own dashboard. Logout clears both browser token keys and the session cookie. Existing sessions from the separate Vite application require a fresh login to establish the Next.js cookie. As before, logout does not revoke already-issued bearer JWTs; they expire after two hours.

Journalist invitation endpoints remain admin-only. Invitations use random tokens, store only SHA-256 hashes, expire after 30 minutes, and send a link through Nodemailer. Passwords require 12–128 characters and use bcrypt cost 12. Token consumption uses an atomic conditional MongoDB update, preventing concurrent reuse. Failed invitation delivery attempts remove the newly created unapproved account so an admin can retry.

## API

| Method | Endpoint | Access / behavior |
| --- | --- | --- |
| POST | `/api/auth/login` | Public; email/password login, token/user response and session cookie |
| POST | `/api/auth/logout` | Clears cookie; validates browser Origin against incoming Host |
| GET | `/api/auth/session` | Bearer token; current user without credentials |
| GET | `/api/journalists` | Admin bearer token; journalist list/statuses |
| POST | `/api/journalists/invite` | Admin bearer token; `{ name, email }` |
| POST | `/api/journalists/set-password` | Public invitation authorization; `{ token, password }` |
| POST | `/api/newsletter/subscribe` | Accepts public newsletter signup and starts double opt-in |

Authentication APIs return no-store responses. Private database/email dependencies are wired through `lib/server.js` with a `server-only` boundary. No Express or CORS server is needed; frontend calls use relative `/api/...` URLs.

## Stage 2: article backend

The journalist dashboard uses the article APIs below for drafting, editing, and submission. The admin dashboard uses the Stage 4 editorial endpoints for review and publication.

| Method | Endpoint | Access and behavior |
| --- | --- | --- |
| POST | `/api/articles` | Active, approved journalist; creates an owned `draft` |
| GET | `/api/articles` | Anonymous: published only; journalist: own articles in any status; admin: all articles |
| GET | `/api/articles/[id]` | Public for published records; journalist can also retrieve own private records; admin can retrieve all |
| PATCH | `/api/articles/[id]` | Journalist: own draft/changes_requested only; admin: editorial fields on any article |
| DELETE | `/api/articles/[id]` | Journalist: own draft/changes_requested only; admin: any article |
| POST | `/api/articles/[id]/submit` | Journalist: own draft/changes_requested to pending_review; no request body |

Use the existing login token in `Authorization: Bearer <token>` for authenticated article operations. Article APIs reuse the existing JWT signature/expiry, current role, active-user and journalist-approval checks. Cookie-only requests are treated as public on reads and unauthorized on writes, consistent with the existing bearer API contract. A supplied invalid/expired token returns 401 rather than silently falling back to public access.

Create example (JSON body):

```json
{
  "title": "New transport proposal announced",
  "summary": "Officials outlined a proposal to improve regional public transport.",
  "content": "Officials outlined the proposed transport programme and its expected impact on regional services. Further consultations will follow.",
  "category": "Politics",
  "featuredImage": "/images/politics.jpg",
  "imageAttribution": "Daily Brief"
}
```

**Validation and fields:**

| Field | Rules |
| --- | --- |
| `title` | Required, trimmed string, 5–200 characters |
| `summary` | Required, trimmed string, 10–500 characters |
| `content` | Required, trimmed string, 50–100,000 characters |
| `category` | Required; exactly Politics, Business, Technology, World, Culture or Sports |
| `slug` | Optional on creation; 1–220 lowercase ASCII letters/digits separated by single hyphens; globally unique |
| `featuredImage` | Optional; empty, HTTP(S) URL without embedded credentials, or root-relative path; up to 2,048 characters |
| `imageAttribution` | Optional trimmed string, up to 500 characters |

Draft creation requires all four core editorial fields. Omitted slugs are generated from the title plus a random suffix; duplicate supplied slugs return 409. Title edits preserve the existing slug unless a new valid slug is explicitly supplied. PATCH accepts only the editorial fields above and requires at least one field. Unknown fields, object/operator payloads, empty required fields and invalid types are rejected; they are never passed through to MongoDB.

`models/Article.js` references `User` through an immutable `author` ObjectId, defaults status to `draft`, and includes `adminFeedback`, `submittedAt`, `publishedAt`, and Mongoose-managed `createdAt`/`updatedAt`. It supports all six statuses: `draft`, `pending_review`, `changes_requested`, `approved`, `published`, `rejected`. The schema declares a unique slug index and indexes for chronological lists, author/status filters and category/status filters. Creation waits for model/index initialization so the unique constraint is ready. No production index creation or data migration was executed during development/testing; indexes initialize against the configured database during normal application use.

Generic create and update requests protect `status`, `author`, `adminFeedback`, reviewer metadata, IDs, version fields, and timestamps. Valid workflow fields in those payloads return 403. Unknown or invalid statuses return 400. Use the editorial endpoints below to change the workflow.

**Filtering and pagination:** `GET /api/articles?page=1&limit=20&category=Politics&status=draft&author=<ObjectId>&q=transport`. Page defaults to 1 (maximum 10,000) and limit defaults to 20 (maximum 100). Both accept positive decimal integers. Category and status use the exact enums above. Author accepts a 24-character hexadecimal ObjectId. Search is literal and case-insensitive across titles and summaries, with a 1–100 character limit. Unknown or repeated parameters return 400. Public results use descending `publishedAt` and ID. Authenticated editorial lists default to descending `createdAt` and ID. A valid page beyond the result set returns an empty list. Journalists can filter only their own inventory. Public callers requesting a non-published status receive 403.

Single-record responses are `{ "article": { "id": "...", ... } }`. Successful mutations also include `message`. List responses contain `articles` and `pagination: { page, limit, total, totalPages }`. Lists omit full content. Detail responses include content. Public responses return `authorName`; authenticated editorial responses use the author ID. Editorial feedback is available only to admins and the owner. Responses use `Cache-Control: no-store`. Deletion returns `{ message, id }` with status 200.

Errors use `{ "message": "..." }`: 400 for invalid data/IDs/filters/JSON, 401 for missing or invalid required authentication, 403 for forbidden roles/fields/filters, 404 for absent or inaccessible private records, 409 for slug conflicts, locked workflow states or concurrent changes, and sanitized 500 responses for unexpected failures. Creation returns 201; other successful operations return 200.

Submission validates the stored article and records `submittedAt`. Returned articles remain `changes_requested` during editing and go back to `pending_review` on resubmission. Submitted, approved, published, and rejected articles are read-only for journalists. The workflow supports draft → pending review, pending review → approved/changes requested/rejected, changes requested → pending review, and approved → published.

The create endpoint accepts an optional `Idempotency-Key` header containing 32 hexadecimal characters. Repeating a keyed create returns the original article for that journalist with HTTP 200 and `replayed: true`. The editor uses this when a save response is lost. Article content supports a restricted HTML vocabulary. The API sanitizes content on create, update and detail responses, including older stored articles, and checks the minimum length against visible text.

Stage 2 verification passed: lint, production build, asset checks, 22 automated tests (14 article plus eight existing authentication tests), and eight compiled-route/Chrome regression tests. Real MongoDB writes/index creation were intentionally not exercised; database persistence and unique-index behavior rely on the declared Mongoose/MongoDB contracts, with conflict handling covered through test doubles.

## Stage 3 journalist workspace

1. Sign in with an active, approved journalist account. The dashboard shows counts for your articles in each workflow status, recent articles and recent revision feedback.
2. Choose **Create Article** and enter a title, summary, category and article body. The Tiptap toolbar supports paragraphs, headings, bold, italic, lists, HTTP(S) links, undo and redo. The editor shows a live word count.
3. Optionally supply a featured-image URL and attribution. **Preview image** loads the image in your browser. Use an external HTTPS image or an existing root-relative image such as `/images/world.jpg`. New images must load successfully before saving. Direct upload is pending.
4. Choose **Save Draft**. The editor retains the article ID and saves later changes to the same draft. **My Articles** lets you search by title or summary, filter by category and status, and move between pages. The sidebar also opens status-specific lists.
5. Edit or delete your own drafts and articles returned for changes. Returned articles show editorial feedback. **Submit for Review** saves the current work first and then asks for confirmation. Pending review, approved, published and rejected articles open read-only.

Use `npm test` for handler tests and `npm run build` followed by `npm run test:browser` for Chrome tests against the isolated mock service. To verify real persistence, install a local MongoDB Community Server binary, set `TEST_MONGOD_PATH` to the `mongod` executable, and run `node --test tests/integration/article-mongo.test.js` after building. This test launches its own loopback MongoDB and Next.js processes, seeds a temporary journalist, and verifies create, replay, update, retrieval after app restart and submission in a disposable database.

## Stage 4 admin editorial workspace

1. Sign in as an active admin and open **News Submissions**. Search by title, filter by category, status or journalist, and use the page controls. The overview lists status totals, recent submissions and latest article updates. **Published News** opens the list with the published filter selected.
2. Open an article to inspect its formatted content, author, image and attribution, status, timestamps, and latest editorial feedback.
3. While the article is pending review, approve it, request changes, or reject it. Changes and rejection require an explanation. The journalist can revise and resubmit when changes are requested, or read the reason on a rejected article.
4. Open an approved article and choose **Publish**, then confirm. The article becomes available through the public API, homepage, its category, the reader, and the sitemap.

All four actions use `POST` with the admin bearer token and a JSON body containing `expectedUpdatedAt`. Copy its exact ISO timestamp from the article detail response. The review actions accept `feedback` with a 2,000-character maximum. Changes and rejection require at least 10 characters of explanatory text. The response contains `message` and `article`. An invalid ID or payload returns 400, missing authentication returns 401, non-admin callers receive 403, missing articles return 404, and a stale version or incompatible status returns 409. Reload the detail after a conflict.

| Route | Required status | Result |
| --- | --- | --- |
| `/api/articles/[id]/approve` | `pending_review` | `approved` with optional feedback |
| `/api/articles/[id]/request-changes` | `pending_review` | `changes_requested` with required feedback |
| `/api/articles/[id]/reject` | `pending_review` | `rejected` with required feedback |
| `/api/articles/[id]/publish` | `approved` | `published` with server-assigned `publishedAt` |

The server applies each transition with a conditional MongoDB update matching the current status and the reviewed version. Review actions record `reviewedBy` and `reviewedAt`. The latest non-empty feedback stays visible to the article owner, and reviewer metadata is admin-only. The public API omits both. In article lists, combine `searchField=title` with `q` to search only titles. Authenticated editorial lists also support `sort=submitted` for latest submissions and `sort=updated` for latest updates.

The isolated MongoDB test also covers changes requested, revision and resubmission, stale and concurrent approval, publication, persisted review metadata, and public detail retrieval after restarting Next.js.

## Stage 5 public news

- Public pages and anonymous article API responses use the same data layer. MongoDB queries require `status: "published"`, sort by descending `publishedAt` and ID, and project only public fields. The byline uses the author's display name. Editorial feedback, reviewer metadata, and private user fields are excluded. The reader validates the slug and returns 404 for invalid, missing, or unpublished stories.
- The homepage uses the latest article as the lead, up to four other recent articles as Featured Stories, the latest article in each category in the hero sidebar, the latest six for Latest News, and the latest three for Latest Highlights. When only one article exists it can also appear in Featured Stories. There are no popularity or manual feature rankings.
- Each category uses its newest story in the hero and the next five for Trending. The Latest grid pages through that category in groups of six. The ticker uses up to six recent unique headlines and follows the selected category on its pages. Other pages use the general ticker. Empty sections omit story cards and offer an appropriate empty state.
- Public news renders on request. React memoization shares matching reads between the ticker and page, and shares the article lookup between metadata and the reader. The application does not retain a cross-request news payload or require explicit publishing invalidation. Publication-time indexes support the bounded article queries. Refresh an already-open page to see new publications.
- Images support credential-free HTTP(S) URLs and root-relative local paths. The browser loads them directly, inside fixed-size containers. Missing or broken images use a neutral fallback. The reader shows image attribution and sanitizes the stored article HTML.
- The article reader emits a canonical link, Open Graph metadata, Twitter card metadata, and NewsArticle JSON-LD. Use the existing `FRONTEND_URL` for the public production origin. Without a valid origin, absolute canonical URLs are omitted and the sitemap has no URLs. The sitemap reads public slugs in batches and is limited to 50,000 URLs, including the homepage and categories.
- The integration test checks the real publication workflow in temporary MongoDB, including an empty site, unpublished 404s, updates without an app restart, category isolation, bylines, and sitemap visibility. Direct image uploads, Cloudinary, and NewsSense remain deferred.

## Stage 6 newsletter

Readers can enter their email at `/subscribe`, on the homepage, or in the footer. The full form lets them choose categories and Daily or Weekly frequency. The short forms use all categories and Daily frequency. Signup returns the same response regardless of subscription status. The confirmation email expires after 24 hours. Eligible pending readers can request a new confirmation after one minute. Unsubscribed readers can sign up again through the same opt-in process.

Both email links open an action page. The token travels in the URL fragment and is submitted in a POST only after the reader confirms. An email scanner opening the link leaves subscription state alone. Subscribers can also unsubscribe using the standard `List-Unsubscribe` header's confirmation-page link. Campaigns use individually addressed email, with an HTML and plain-text alternative.

In **Admin → Newsletter**, the **Subscribers** tab shows live counts, searchable and filterable records, pagination, and deactivation. The **Campaigns** tab lets admins compose a subject and introduction, select up to 12 published articles, save a draft, preview it, send a labeled test, confirm a send, and view delivery outcomes. The editor accepts plain text or safe HTML. Send controls require saving changes first. The campaign checks article publication again before each delivery.

MongoDB stores subscribers with normalized unique email addresses, consent dates, preferences, and hashed tokens. Campaigns store author, draft version, status, timestamps, selections, and a bounded per-recipient log. Delivery results distinguish SMTP acceptance, rejection, uncertainty, and skipped recipients. Draft updates require the version returned by the API.

| Methods | Route | Access |
| --- | --- | --- |
| POST | `/api/newsletter/subscribe` | Public; requires `email` and `consent: true` |
| POST | `/api/newsletter/confirm`, `/api/newsletter/unsubscribe` | Public; requires `token` |
| GET | `/api/admin/newsletter/stats`, `/api/admin/newsletter/subscribers`, `/api/admin/newsletter/campaigns` | Admin |
| POST | `/api/admin/newsletter/subscribers/[id]/deactivate` | Admin |
| POST | `/api/admin/newsletter/campaigns` | Admin; subject, introduction, and optional published article IDs |
| GET, PATCH | `/api/admin/newsletter/campaigns/[id]` | Admin; PATCH accepts draft fields and `expectedUpdatedAt` |
| POST | `/api/admin/newsletter/campaigns/[id]/test` | Admin; `email` |
| POST | `/api/admin/newsletter/campaigns/[id]/send` | Admin; `confirm: true` and `expectedUpdatedAt` to start a draft |

Sending supports up to 25 eligible subscribers per campaign, one recipient per awaited HTTP call. The dashboard requests each step and can resume a campaign after an interruption. MongoDB records the attempt before SMTP, fences concurrent workers with a lease, and skips previously attempted recipients. Daily and Weekly preferences enforce at least 24 hours or seven days between delivery attempts. When articles are included, recipients receive only stories matching their categories. A campaign with only an introduction can reach all eligible categories.

Use the existing SMTP account and app password. The newsletter uses bounded SMTP calls and keeps invitation behavior on its original transport. Set `FRONTEND_URL` to the HTTPS public origin and keep the newsletter signing secret stable for unsubscribe links. The repository targets a Node.js server and contains no configured deployment deadline. The three SMTP endpoints declare a 60-second route budget. Confirm the deployed host's actual limit and the sender's [Gmail limits](https://support.google.com/mail/answer/22839) before enabling delivery. SMTP acceptance confirms relay handoff. Inbox placement and bounce processing are outside this stage.

Request limits apply per Node process. The per-address signup cooldown and campaign leases live in MongoDB. Higher-volume or multi-instance delivery needs shared rate limits, durable scheduling, and delivery reporting. The application has no automatic sending when an article is published.

Run `npm test` for model and handler tests, `npm run build` followed by `npm run test:browser` for Chrome with captured email, and set `TEST_MONGOD_PATH` before running `node --test tests/integration/article-mongo.test.js` for real isolated persistence and captured SMTP. The integration test starts a disposable MongoDB server and verifies subscriber persistence and campaign resumption across Next.js restarts.

## Verification and maintenance

```bash
npm run db:check       # Read-only MongoDB ping; no user-record reads or writes
npm run build
npm run test:browser   # Uses an isolated server on port 3001, not the production DB
```

Browser tests use the locally installed Chrome channel. If Chrome is unavailable, install a Playwright browser and adjust `channel` in `playwright.config.js`. Port 3001 must be free. Tests explicitly preload in-memory database and captured-email adapters; the application never imports this fixture in normal operation. The mock mail artifact and screenshots are ignored. No production accounts are created or modified and no email is sent by `npm test` or `npm run test:browser`.

ESLint is kept at 9.39.5 for compatibility with Next's current React/import/accessibility lint plugins. npm prints an ESLint 9 deprecation notice; lint runs successfully and the dependency tree has no invalid peer dependencies. Upgrade this toolchain together when those plugins support ESLint 10.

The original maintenance scripts are preserved as explicit root commands:

```bash
npm run admin:create   # Actually writes an initial admin, only if none exists
npm run email:test     # Actually sends a diagnostic message to EMAIL_USER
```

Neither command runs during installation, builds or tests. Neither was run during migration. Existing admin and journalist records are retained.

See `Task.md` for actual check results and remaining work. Framework setup follows the official [Next.js App Router documentation](https://nextjs.org/docs/app/getting-started/installation), [Next.js Proxy documentation](https://nextjs.org/docs/app/api-reference/file-conventions/proxy), and [Tailwind CSS Next.js guide](https://tailwindcss.com/docs/installation/framework-guides/nextjs).

## Existing limitations

- Direct featured-image uploads, Cloudinary, and Stage 7 NewsSense AI remain pending. Stage 6 newsletter sending is designed for small, manually operated lists.
- About, Contact, Privacy Policy, Terms and Editorial Policy pages do not exist; their original footer links reach the not-found page.
- External Google font stylesheets are preserved. The original Glacial Indifference font request may fall back if Google Fonts cannot supply that family; font rendering requires external access.
- The original `latest1.jxl` asset remains unchanged; browser support for JPEG XL varies.
- Real delivery and production-account login were intentionally not tested. Account workflows are covered with mocks; MongoDB connectivity is verified separately through a read-only ping.

## Recovery

Before cleanup, every original frontend/backend source, config, lockfile, environment file and asset was copied to `.recovery/source/`, and archived as `.recovery/daily-brief-original.zip`. Dependency directories are excluded because their lockfiles allow reinstalling them. `.recovery/inventory.json` records SHA-256 hashes and `.recovery/archive-verification.json` records archive verification. `.recovery/migration-map.json` maps every original file to its replacement or archived obsolete scaffold. Both recovery copies contain private credentials and are ignored by Git. Old Vite/nodemon processes were stopped; Windows-locked empty legacy directory shells were moved under ignored `.recovery/locked-frontend` and `.recovery/locked-backend`, leaving neither directory at the application root.

To recover the original project, extract that ZIP into a **separate directory**, reinstall dependencies inside its frontend/backend folders, and run their original development commands. Do not extract over the migrated root. Root configurations/README are also included in the recovery archive. No Git history was rewritten and nothing was pushed or deployed.
