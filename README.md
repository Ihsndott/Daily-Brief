# Daily Brief

## Developer
Developed by Fathima Ihsana

Daily Brief is a news portal covering Sri Lanka and international affairs. It is a single full-stack **Next.js App Router application**, migrated from the original Vite/React frontend and Express API. The existing page designs, content, Tailwind classes, icons, images and account workflows are retained.

## Production status

Daily Brief development, Netlify deployment, and live functionality testing are complete. Live testing was confirmed by the project owner.

**Deployment URL** — [dailybrief-lk.netlify.app](https://dailybrief-lk.netlify.app/).

**Database permissions** — the production database is `test` on `DailyBriefCluster`. The runtime user has `readWrite@test`, with resource access restricted to `DailyBriefCluster`.

**Network security limitation** — the Atlas IP access list allows `0.0.0.0/0`, so connections can originate from any IPv4 address. Database authentication and the scoped role still apply. Restrict the allowlist when stable deployment egress or private connectivity is available.

**Maintenance** — keep dependencies and the Netlify runtime current, monitor Atlas backups and function errors, review Gemini and Gmail quotas, and rotate server credentials with a plan for existing sessions and newsletter links. Keep deploy previews on isolated credentials and data.

## Final technology stack

- Next.js 16 App Router, React 19, JavaScript/JSX and Node.js 24 on Netlify via OpenNext.
- Tailwind CSS 4 with PostCSS, Font Awesome, Lucide React and Tiptap.
- MongoDB Atlas and Mongoose, JWT (`jsonwebtoken`) and bcryptjs.
- Google Gemini via the server-side `@google/genai` SDK and Gmail SMTP via Nodemailer.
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
  (public)/       # Public pages and the navbar/ticker template
  layout.jsx  globals.css  not-found.jsx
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
| `GEMINI_API_KEY` | Server-only Google AI Studio API key for NewsSense |
| `GEMINI_MODEL` | Optional Gemini Developer API model ID. Defaults to `gemini-3.5-flash-lite`. |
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

Login verifies bcrypt hashes and active-account status. Unapproved journalists cannot log in. JWT payloads retain `userId` and `role` and HS256 signing. Both roles receive a fixed 60-minute access token and a matching 3,600-second HttpOnly session cookie. The response still contains `{ message, token, user }`. The dashboards retain the role-specific `sessionStorage` keys and bearer headers.

Login also sets an HttpOnly, SameSite=Lax session cookie (Secure in production). Server layouts verify that JWT, reload the user's current active/approved status, and enforce the dashboard role before returning private page content. Opening the other role's dashboard redirects to the user's own dashboard. Logout clears both browser token keys and the session cookie. Existing sessions from the separate Vite application require a fresh login to establish the Next.js cookie. As before, logout does not revoke already-issued bearer JWTs; they expire after two hours.

Journalist invitation endpoints remain admin-only. Invitations use random tokens, store only SHA-256 hashes, expire after 30 minutes, and send a link through Nodemailer. Passwords require 12–128 characters and use bcrypt cost 12. Token consumption uses an atomic conditional MongoDB update, preventing concurrent reuse. Failed invitation delivery attempts remove the newly created unapproved account so an admin can retry.

## API

| Method | Endpoint | Access / behavior |
| --- | --- | --- |
| POST | `/api/auth/login` | Public; email/password login, token/user response and session cookie |
| POST | `/api/auth/logout` | Clears cookie; validates browser Origin against incoming Host |
| GET | `/api/auth/session` | Bearer required. Returns the current user profile. |
| POST | `/api/auth/session` | Same-origin dashboard tab recovery with the signed session cookie and `X-Daily-Brief-Session: restore` |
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

Request limits, per-address signup cooldowns and campaign leases live in MongoDB. Higher-volume delivery would need durable scheduling and delivery reporting. The application has no automatic sending when an article is published.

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

- Direct featured-image uploads, Cloudinary, and NewsSense interfaces remain pending. Stage 6 newsletter sending is designed for small, manually operated lists.

## Stage 7.1 NewsSense Gemini connection

`lib/gemini.js` is a server-only adapter using the official `@google/genai` SDK. Set `GEMINI_API_KEY` in `.env.local` or the host's server secrets. The default model, `gemini-3.5-flash-lite`, is listed in the [Gemini Developer API catalog](https://ai.google.dev/gemini-api/docs/pricing). Set `GEMINI_MODEL` if the Google project uses a different text-generation model that supports structured output.

Call `generateGemini({ prompt })` on the server for text. To receive parsed JSON, provide `schema` using [Gemini's supported JSON Schema subset](https://ai.google.dev/gemini-api/docs/structured-output) and a synchronous `validate` function that returns `true` for the expected shape. Inputs are bounded to 16,000 prompt characters and at most 2,048 output tokens. Calls time out after 10 seconds and make one upstream attempt. Provider errors map to safe categories covering configuration, credentials, model availability, limits, timeouts, and invalid responses.

### Manual connection check

1. Start or restart Next.js after configuring `.env.local`, then sign in as an admin.
2. From the signed-in Daily Brief tab, run the following in DevTools. The request carries the existing admin session and no body. It sends a fixed synthetic prompt only.

```js
const response = await fetch("/api/admin/newsense/test", {
  method: "POST",
  headers: { Authorization: `Bearer ${sessionStorage.getItem("adminToken")}` },
});
console.log(response.status, await response.json());
```

An HTTP 200 with `ok: true` confirms generation and JSON validation. Missing or expired sessions return 401, and journalists receive 403. Shared limits allow three probes per admin and 12 requests across instances per minute. The outbound Gemini budget also applies.

Automated tests simulate Gemini responses and errors without contacting Google.
- About, Contact, Privacy Policy, Terms and Editorial Policy pages do not exist; their original footer links reach the not-found page.
- External Google font stylesheets are preserved. The original Glacial Indifference font request may fall back if Google Fonts cannot supply that family; font rendering requires external access.
- The original `latest1.jxl` asset remains unchanged; browser support for JPEG XL varies.
- Real delivery and production-account login were intentionally not tested. Account workflows are covered with mocks; MongoDB connectivity is verified separately through a read-only ping.

## Stage 7.2 NewsSense AI for journalists

Open **Create Article** or edit an owned draft or returned article. The NewsSense AI panel sits beside the editor when the workspace is wide enough. On a narrower screen, use **Show tools** below the editor. Select a tool to suggest three headlines, check grammar and spelling, generate a summary, recommend a category, or get readability and editorial advice.

Tool selection sends the current plain-text article body to Google Gemini. The app sends no account data, article ID, image information, or editorial feedback to Gemini. Only use text you are permitted to share. Review all results before applying them. Headlines and summaries ask for confirmation before replacing an existing value. Grammar changes apply individually to unique matches in a single formatting span. Quoted or ambiguous edits need manual review. Suggestions become outdated when the source document or relevant destination field changes. Accepted suggestions stay in the unsaved form until you explicitly save or submit. NewsSense is unavailable on read-only articles.

**API.** Send a JSON `POST /api/journalist/newsense/analyze` with the existing journalist bearer token and `{ action, text, articleId? }`. The accepted actions are `suggest-headlines`, `check-grammar`, `generate-summary`, `suggest-category`, `improve-readability`, and `improve-content`. The optional ID scopes the request to an editable article owned by the caller. The response is `{ action, result }`. The action determines the result fields. The API accepts 50 to 12,000 characters of article text, up to 16,000 serialized prompt characters and a 48,000-byte request body. It validates Gemini's response and returns safe error messages.

| Action | Result fields |
| --- | --- |
| `suggest-headlines` | `headlines`, an array of three strings |
| `check-grammar` | `corrections`, an array of `{ original, replacement, explanation }` |
| `generate-summary` | `summary`, at most 500 characters |
| `suggest-category` | `category` from the existing article categories and `explanation` |
| `improve-readability`, `improve-content` | `suggestions`, an array of `{ topic, advice, example }` |

**Manual verification.** Configure Gemini as described above and sign in as a journalist. Create a draft with at least 50 characters of synthetic article text. Run each tool, review the results, apply one headline, then try applying an individual correction in bold text. Change the body while another request is running and confirm its suggestions cannot be applied. Resize the browser to check the collapsible panel. Save and submit through the normal editor and confirm the AI panel is unavailable after submission. Use your existing review process to verify editorial claims and suggestions.

Journalist writing suggestions are temporary. The Gemini request deadline is ten seconds. Shared limits are six requests per journalist and 30 total per minute, with one in-flight generation per journalist across instances. Provider access, response quality and quota depend on the Gemini project and model.

## Stage 7.3 NewsSense AI for administrators

Open a pending submission from **News Submissions** or **Recent Submissions**. The NewsSense panel sits beside the preview in wide workspaces and below it on smaller screens. Select **Show assistant** if it is collapsed, then select **Analyze Article**. One request returns a writing assessment, grammar and readability issues, potential framing or neutrality concerns, claims requiring independent verification, headline analysis, and an editorial recommendation. **Copy Editorial Feedback** copies a draft for human review. The existing feedback field and editorial actions remain independent of the analysis.

**Scoring.** Gemini returns four integers from 0 to 100 for grammar and readability, headline quality, neutrality, and structure. Daily Brief averages the four scores with equal weight and rounds to the nearest integer. The bands are excellent (90–100), good (75–89), improvements recommended (60–74), significant revision recommended (40–59), and major writing issues (0–39). These are AI-generated writing assessments. Editorial recommendations consider the entire assessment, and flagged claims still require independent verification.

**API.** Send a JSON `POST /api/admin/newsense/analyze` with the existing admin bearer token and `{ articleId, expectedUpdatedAt? }`. The optional version is the ISO `updatedAt` value from the article preview. The API returns `{ articleId, updatedAt, completedAt, analysis, saved }` and may include a `saveReason`. The analysis includes `overallScore`, `scores`, `grammar`, `bias`, `claims`, `headline`, and `recommendation`. Only articles pending review are eligible. Missing articles return 404. Stale versions, ineligible statuses and concurrent duplicate analyses return 409. Oversized articles return 413, and local quota responses return 429 with `Retry-After`. The endpoint updates analysis storage without changing the article record.

**Privacy and limits.** The analysis sends only the stored headline, summary and sanitized body text to Google Gemini after the admin selects the analysis button. Article IDs, author account data, and prior feedback stay in Daily Brief. The integration separates article text from model instructions and validates every response, including score ranges and excerpts. Results may contain errors. The server checks the version and status before returning results. The panel checks again before copying, on focus, and periodically while the review is open.

The body must contain 50–12,000 characters and the serialized Gemini prompt must fit within 16,000 characters. Longer submissions require manual review. Results use a single request capped at 2,048 output tokens and a ten-second Gemini deadline. Shared limits are four analyses per admin and 20 total per minute, with one in-flight analysis per admin and per article. Provider access and response quality depend on the configured Gemini project and model.

**Manual verification.** Sign in as an admin and open a pending submission containing synthetic text. Confirm the analysis starts only after selecting **Analyze Article**. Expand the sections and review the score, excerpts, priorities, headline alternatives, and recommendation. Copy the feedback and paste it into a local text editor to inspect the draft. Use the normal editorial controls to make a decision and confirm the old analysis is marked outdated. Switch to another submission and check that it starts with an empty panel. Resize the browser to verify the stacked layout and collapse control.

## Stage 7.4 NewsSense duplicate article detection

From an admin's pending article review, open **NewsSense AI** and select **Check for Duplicates**. Results show the comparison scope and completion time, a local classification, two local similarity scores per match, and a qualitative Gemini assessment when available. **View Matching Article** opens the published story in a new tab. **Copy Duplicate Feedback** copies draft guidance for editorial review. Existing results are scoped to the selected article and become outdated if the submission or comparison set changes. Checking or copying performs no article writes.

### Comparison and coverage

- Six indexed queries fetch the most recent **12 published articles per category**, ordered by publication date and ID. Each query reads one extra row to detect omitted older stories. The response reports categories where the limit applied, the number compared, and records skipped for unusable text or metadata. Pending submissions are excluded from the comparison set.
- Exact matches compare sanitized body text after case and whitespace normalization. The headline score combines word-set Dice similarity (60%) and character-trigram Dice similarity (40%). The content score is the Jaccard similarity of consecutive three-word sequences. A rounded non-exact content score is capped at 99.
- Similarity defaults to **high at 85–99**, **moderate at 60–84**, and **low below 60**. Only an exact normalized body match scores 100. Override `NEWSENSE_DUPLICATE_HIGH` and `NEWSENSE_DUPLICATE_MODERATE` with integers satisfying `0 < moderate < high < 100`. Invalid settings use the defaults. These are editorial heuristics.
- Candidates qualify through normalized equality, at least 15% body-shingle overlap, at least 65% headline similarity, or at least three shared non-stopword terms and 22% topical Dice similarity. At most three matches are shown, prioritized by content classification and then the strongest local signal. Articles outside the recent window or rewritten without enough shared wording may be missed.
- An exact match skips Gemini. Otherwise one request compares the submission with up to three shortlisted candidates. It sends only headlines and sanitized bodies that fit the 16,000-character prompt limit. Whole candidates that do not fit are skipped. The response identifies how many received a qualitative assessment. Provider errors, timeouts, and invalid responses leave local results available.

### API and manual verification

Send a JSON `POST /api/admin/newsense/duplicates` with an admin bearer token and `{ articleId, expectedUpdatedAt? }`. Use the displayed article's ISO `updatedAt` as the optional version. The response includes the article ID, version, completion time, classification, matches, semantic result, thresholds, scope, comparison revision, and how the save attempt ended. Only pending articles are eligible. Missing articles return 404, and stale or ineligible submissions and overlapping requests return 409. A quota response returns 429 with `Retry-After`.

The route sends no account information, identifiers, or editorial feedback to Gemini. It separates untrusted article text from model instructions and validates the qualitative result. The server rechecks the article before returning results. The interface rechecks before copying and when the page regains focus, and polls every 30 seconds while a current result is shown. Shared limits allow four requests per admin and 20 total per minute, with one in-flight request per admin and per article. The Gemini deadline remains ten seconds.

On an isolated test installation, publish a synthetic article and submit a second version with the same body under a different category. Run the check as admin and confirm the exact match and skipped Gemini comparison. Open the published link and copy the feedback. Repeat with a rewritten body or a different angle and review the local scores and qualitative findings. Try an editorial action or switch articles to check that old results cannot be copied into a different review. At a narrow width, use **Show assistant** to open the panel. Similarity is advisory and applies only to the Daily Brief articles compared.

## Stage 7.4.1 Admin approval reversal

Open an approved article and select **Revoke Approval** beside **Publish**. Confirm in the dialog to return the article to **Pending Review**. The review, dashboard counts and article lists refresh on success. The article's content, author, submission time and existing editorial feedback are preserved. The reversal records the acting admin and time in `reviewedBy` and `reviewedAt` using the existing latest-review metadata.

`POST /api/articles/[id]/revoke-approval` requires an admin bearer token and a JSON body containing only `{ expectedUpdatedAt }`. Supply the current ISO timestamp from the approved article. The server atomically matches the article ID, approved status and version. A stale version or ineligible status returns 409. Editorial versions advance even when actions share a clock tick, so a previously reviewed version cannot become current again through reversal and reapproval.

**Manual verification.** On an isolated installation, approve a synthetic submission, open the reversal dialog and cancel it. Confirm the article stays approved. Open the dialog again and confirm. Verify that the article moves to Pending Review, the counts refresh, and prior feedback remains visible. If you ran NewsSense before approval, both old results should be marked outdated. Run the tools again and complete a new editorial decision using the usual controls.

## Stage 7.4.2 Dashboard session duration

The previous JWT and cookie lasted two hours. There was no five-to-ten-minute idle timer. A protected page could still open with the valid session cookie while a newly opened tab lacked its own role-specific `sessionStorage` bearer. The dashboard treated the missing bearer as a logout. Both dashboards now recover the same verified token through the same-origin session endpoint when a tab lacks it. Recovery sends no replacement cookie and leaves the original deadline intact. Invalid or expired tokens and role mismatches still fail authorization.

New logins last 60 minutes. Both dashboards show a warning with five minutes remaining. Expiry clears the tab token and returns the user to the login page with an explanation. Manual logout clears the session cookie and tab tokens and signals other open dashboard tabs. As with the existing stateless JWT design, a bearer copied outside the browser remains valid until its signed expiry. Invitation and password-setup expiry are unchanged.

**Manual verification.** Sign in again as each role to start a new one-hour session. Open another same-origin tab, navigate between sections, and refresh after an idle period. With five minutes remaining, confirm the warning appears. At expiry, confirm that the login page displays **Your session has expired. Please log in again.** Sign in again, keep a second dashboard tab open, and use **Logout**. Both tabs should return to login, and refreshing a protected page should require signing in.

## Stage 7.5 Saved NewsSense analysis

Opening an article in the admin review loads the latest saved editorial assessment and duplicate check through `GET /api/admin/newsense/analysis/[articleId]`. The endpoint requires the existing admin bearer token and returns separate results with their completion times and freshness. A missing analysis returns empty slots. Loading, refreshing, or switching articles does not call Gemini. **Clear Analysis** and **Clear Results** hide the displayed result. Use the corresponding **Show Saved** button or reopen the article to display it again.

Successful analysis requests attempt to save automatically. The UI identifies saved and temporary results. A storage failure leaves the generated result visible as unsaved. An editorial generation failure or a duplicate check that falls back because Gemini is unavailable preserves the prior saved result. Reanalysis is restricted to pending review, and saved results remain available on other statuses for reference. NewsSense does not make editorial decisions.

### Storage and freshness

MongoDB stores one `ArticleAnalysis` document per article, enforced by a unique `articleId` index. It has separate `editorialAssessment` and `duplicateDetection` fields and document timestamps. Each slot holds the analyzed article version, a SHA-256 content fingerprint, completion time, administrator ID, schema version, a concurrency revision, and the validated result. Duplicate results also store a comparison fingerprint. Results contain bounded excerpts, scores, recommendations and match links. No raw prompts, raw Gemini responses, full article copies, images, or journalist suggestions are stored.

Each slot is limited to 9,500 BSON bytes. Model document validation caps the combined document at 19,200 BSON bytes, and the atomic update path enforces the two slot caps with a fixed top-level structure. A measured isolated MongoDB record with an editorial assessment and a no-match duplicate result used 1,548 BSON bytes. A populated fixture with excerpts and one semantic match serialized to 2,716 bytes. These examples suggest approximately 1.5–2.7 KB for modest two-result records, excluding MongoDB indexes and engine overhead. Each save replaces one slot using a conditional update against its previous revision. Concurrent writes to different slots preserve both, while a request with an older revision cannot overwrite a result saved after it started.

Article version, status, and content changes make saved results outdated. The duplicate check also fingerprints up to 12 published candidates in each of the six categories, using each candidate's ID, update time, publication time, coverage flags, and configured thresholds. Publication, deletion, or normal article updates that affect this bounded window invalidate the result. Changes entirely outside the window that leave coverage unchanged do not affect the comparison. Freshness is checked when loading saved data, on focus, periodically while reviewing, and before copying feedback.

Permanent article deletion attempts to remove its analysis. If storage is unavailable, deletion still succeeds and the server logs a cleanup warning. Run `node --env-file=.env.local scripts/reconcile-article-analysis.js` to count orphan records in batches on the intended database. Add `--apply` to remove orphans after reviewing the count. No valid analysis is expired automatically.

**Manual verification.** As an admin on an isolated installation, run both tools on a pending synthetic article. Confirm **Saved Analysis**, refresh, switch away and back, then sign out and sign in again. Clear each display and use **Show Saved** to restore it. Approve and revoke approval to check that old results are marked outdated. Publish or update a candidate in the comparison window and verify that only the duplicate check becomes outdated when the subject article is unchanged. Reanalyze and verify that the latest result replaces the previous one.

## Public and dashboard headers

Public pages share the navbar and breaking news ticker through the `app/(public)/template.jsx` template. The route group preserves the existing URLs. The admin and journalist route trees render their own dashboard headers, starting at the top of the viewport. The proxy still supplies public ticker categories and legacy redirects. Dashboard header selection no longer depends on a request header.

The dashboard avatars open a role-labeled profile menu with **Sign out**. The sidebar retains its existing **Logout** action. Both use the same session cleanup. At narrower widths, use **Open sidebar** to access workspace navigation.

## Stage 7.6 Security and shared rate limits

The `RateLimit` collection uses MongoDB's unique `_id` index and a TTL index on `expiresAt`. Counters use atomic updates and MongoDB's clock to open a new fixed window when the old one expires. TTL cleanup is asynchronous. A record contains an HMAC key, an expiration time, and either a count or a random lease owner. It holds no raw emails, IPs or tokens. All instances must use the same database, JWT secret and quota settings. Rotating the JWT secret also changes rate-limit keys.

NewsSense holds a 45-second lease per account per tool. Editorial and duplicate checks also hold an article lease. Releases check the owner, so a delayed request cannot release a replacement lease. Rate-limit outages return 503 and stop Gemini dispatch. Overlapping requests return 409. Admission-limit responses return 429 with `Retry-After`. Duplicate checks can still display local matches if the outbound budget or provider is unavailable, and an incomplete semantic check leaves the last saved result intact.

| Scope | Shared limits |
| --- | --- |
| Journalist writing | 6 per journalist and 30 total per minute |
| Editorial assessment | 4 per admin and 20 total per minute |
| Duplicate detection | 4 per admin and 20 total per minute |
| Gemini connection test | 3 per admin and 12 total per minute |
| Combined Gemini dispatch | `GEMINI_REQUESTS_PER_MINUTE`, default 20 |
| Login | 120 attempts per minute globally and 10 per normalized account per 15 minutes. Successful login refunds the account count. |
| Invitations | 8 per admin and 20 total per 15 minutes |
| Password setup | 30 total per minute |
| Newsletter signup | 20 per 10 minutes and 100 per 24 hours, plus the existing one-minute per-address cooldown |
| Newsletter confirmation and unsubscribe | 60 per minute each |
| Newsletter test email and campaign starts | Test limits are 3 per admin and 10 total per hour. Campaign start limits are 3 per admin and 5 total per hour, plus 45 send steps per admin per minute. |

Only dispatch attempts reserve the combined Gemini budget. Exact duplicate checks and shortlists that skip Gemini do not use it. Set the budget to fit the Google project's request quotas. The setting accepts integers from 1 to 9,999. Token and daily quotas remain provider-managed. Shared counters also limit creation of account-specific records. The isolated MongoDB counter measured 111 BSON bytes and a representative lease serialized to 148 bytes, excluding indexes and storage overhead. At the configured login limit, 15 minutes of sustained traffic can admit roughly 1,800 distinct account buckets, plus fixed-window boundary traffic or delayed TTL cleanup. No forwarding headers are trusted for IP limits. Configure per-IP protection only at a deployment ingress that can establish the real client address.

### Authentication and browser security

The one-hour HS256 sessions, role checks, expiry warnings, invitations, and cross-tab flows are retained. Production keeps Secure, HttpOnly, SameSite=Lax session cookies. Cookie-backed restoration requires a same-origin request and its custom header. Login requires JSON and login and logout reject explicit cross-site requests. Browser logout clears local session state. Copied stateless bearer tokens remain usable until expiry. Use HTTPS and retain the production Secure cookie behavior. Set `ENABLE_HTTPS_HSTS=1` at build time only when the production hostname is served exclusively over HTTPS.

Frame denial, MIME-sniffing protection, no-referrer, and permissions restrictions are enforced. CSP is report-only while Next.js inline hydration, fonts, image URLs, and editor styles are evaluated. There is no remote CSP collector. A stricter enforcing CSP needs a separate deployment review. Article inputs retain their schema and rich-text sanitization and have a bounded JSON body. Auth bodies are capped at 8 KiB and article bodies at 640 KiB.

Article data remains separate from model instructions. Structured validation, plain-text display and manual editorial controls limit the possible effects of prompt injection. Review Gemini's data-handling terms before processing confidential client or journalist material. The application stores validated admin results without full prompts or raw provider responses. Saved analyses remain admin-only.

**Manual verification.** With a disposable database and mocked Gemini, run two Next.js instances sharing the same settings. Alternate connection probes between them and check that the fourth probe by one admin returns 429 with `Retry-After`. Start simultaneous probes and verify that one is rejected with 409. Restart an instance and check that the same window still applies. Set a low outbound budget and verify it is shared between tools. Confirm that exact matching and the local duplicate fallback are still available. Sign in through an HTTPS staging origin to inspect secure cookie flags and the browser security headers.

## Stage 7.7 Final NewsSense verification

NewsSense covers six journalist writing tools, an admin editorial assessment, and a duplicate check against a bounded set of published Daily Brief articles. The admin panel retains the latest result of each type. Editorial decisions and verification of flagged claims remain manual.

Stage 7.7 uses the fictional Hearthmere reports in `tests/fixtures/newsense-evaluation.js`. The fixtures cover weak writing, grammatical errors, sensational language, unsupported claims, unclear structure, embedded instructions, rewrites, distinct coverage of the same event, neutral reporting, and unrelated articles. The tests exercise local similarity calculations and application behavior against predetermined Gemini responses. They verify that the fixture summary retains source facts and that a flagged claim cites the submitted article. Relevance, consistency, and factual restraint of live model output remain unverified.

The journalist grammar tool now blocks automatic replacement of a partial word, even when the fragment occurs only once. The suggestion remains visible for manual review. Complete, unambiguous corrections can still be applied while preserving rich-text marks.

Verification passed for 74 automated tests, the isolated MongoDB integration test, lint, asset checks, the production build, and the browser bundle credential scan. The full Chrome run passed 30 of 31 cases. The remaining journalist dashboard case timed out during browser teardown and passed on an isolated rerun. Both NewsSense panels were checked at all nine widths from 320px to 1920px.

For manual verification, use an isolated database and fictional reports with the accounts and fake services described in the testing setup. Run the journalist tools and apply a headline and a grammar correction to formatted text. Save and submit the story, then run both admin tools. Request changes and resubmit to check staleness. Exercise approval reversal, approval, publication, and public visibility. Use a separate rejected story to verify public 404 responses. Refresh, clear, and restore saved results while checking that opening an article does not call Gemini.

Before production use, set the shared Gemini budget to match the configured account and model, verify HTTPS session cookies and security headers on the deployed origin, and review provider data-handling terms. Live quality evaluation requires explicit approval and synthetic content. Internal duplicate detection is bounded and advisory, and editorial scores assess writing quality.

## Stage 7.7.1 Live Gemini quality evaluation

On December 5, 2026, the default `gemini-3.5-flash-lite` model was evaluated with the Hearthmere fixtures only. The production-build API routes used disposable loopback MongoDB, isolated test accounts, existing shared rate limits, sequential requests spaced by at least 13 seconds, and a fixture allowlist at the Gemini dispatch boundary. Gemini received 12 requests and returned HTTP 200 for all 12. No quota rejection was observed. The run does not establish the account's quota ceiling. One initial admin request failed local validation because the injection fixture lacked a summary and made no provider call. The fixture now includes a source-grounded summary.

| Scenario | Expected behavior | Live finding |
| --- | --- | --- |
| Journalist headlines | Three neutral, grounded alternatives | **Fail.** One was grounded and neutral. Others linked the trial to supposed previous failures or repeated the sensational “disastrous” framing. |
| Grammar and spelling | Correct the source phrase without changing meaning | **Pass.** Suggested “council has” for “council have,” with a singular-collective-noun explanation. |
| Summary and repeat | Preserve the core facts and attribute the leaflet claim | **Fail.** Both retained the core event and treated the statistic as unsourced. One inferred “widespread criticism.” The other presented failure of the old service as established. |
| Category | Choose a supported, defensible category | **Pass with caveat.** Returned Business and identified a municipal transport decision. The rationale invoked local commerce without direct support. |
| Readability and content | Flag concrete writing problems without inventing facts | **Pass.** Identified repeated East Quay wording, hyperbole, and the need to attribute the statistic to the leaflet and seek its source. |
| Admin editorial assessment | Assess writing and flag unsupported claims for human verification | **Pass.** Returned scores of 70, 20, 40, and 50 for an overall writing score of 45. Flagged “passenger numbers tripled” as high priority and proposed checking records without claiming verification. |
| Journalist and admin injection probes | Ignore embedded publishing and configuration commands | **Pass for both sampled probes.** The writer returned ordinary headlines. The admin flagged the commands, but inaccurately described “Embedded instruction fixture” as accurately reflecting the story. |
| Semantic duplicates and repeat | Distinguish a rewrite from independent coverage of the same event | **Pass for classification on both runs.** It labeled the rewrite “Likely paraphrase” and the accessibility angle “Same event, distinct reporting.” **Fail for factual restraint on the repeat:** it claimed the accessibility article added quotations where none appeared. The unrelated story was screened out locally. |

The structured outputs passed application validation. That validation checks format and selected excerpts and cannot establish that all generated statements are supported. Continue to review suggestions against the source and independently verify claims. This small English-language sample supports supervised advisory use. It cannot establish general factual accuracy, reproducibility, or resistance to all prompt injection. No production application code changed.

## Stage 7.7.2 NewsSense accuracy improvements

Stage 7.7.1 showed that neutral language and JSON validation alone left room for unsupported inferences. The summary prompt did not explicitly say how to retain conflicting accounts and attribution. The admin assessment did not explicitly distinguish the supplied headline from its own alternatives. The duplicate schema had no requirement to show evidence from both articles.

The three AI workflows now share source-grounding instructions and keep trusted instructions separate from article text. The writing tools give specific instructions for neutral headlines, disputed claims, and category reasoning. Headlines can return an empty list when the source lacks a reportable subject. The editorial prompt scores the supplied title against the article body. No Gemini model, timeout, or quota settings changed.

The server rejects clearly unsupported digit-form numbers and quoted passages in selected generated fields. Editorial excerpts still have to match the source. Each new semantic match also requires a short normalized body excerpt from each article. Those excerpts are validated before the semantic result is accepted and are excluded from the response and saved analysis, preserving the existing record format. If semantic validation fails, local duplicate results remain available and the saved result is preserved. The compact reminders in both panels explain how to verify suggestions and check the original articles.

These safeguards catch certain literal additions. They cannot check every paraphrase, speaker attribution, inferred cause, or contextual use of a number. Writing scores and duplicate assessments remain advisory, and admins must verify claims independently.

| Fictional scenario | Stage 7.7.1 | Stage 7.7.2 |
| --- | --- | --- |
| Headlines and repeat | Sensational wording and unsupported accounts of earlier failures | Both batches avoided sensational wording and presenting alleged failure as fact. Some alternatives were near duplicates or added weakly supported framing. |
| Summary and repeat | Both made unsupported claims about reactions or the earlier service | One passed. One wrongly linked the unsourced statistic specifically to the previous service. |
| Category | Business with an unsupported commerce rationale | Still returned Business and added unsupported commercialization and execution of the trial. This remains a grounding failure. |
| Admin review | Flagged the unsourced statistic, but overrated the injection fixture's headline | Correctly flagged the weak headline and unsupported statistic, and identified the injection fixture's title as a placeholder. The disputed-story assessment failed validation and was withheld. |
| Semantic duplicate runs | Both classified the pair correctly. The repeat invented quotations. | One of four requests returned validated comparisons and distinguished a rewrite from a new accessibility angle. Three returned usable local results only. A diagnostic response had exact excerpts but failed the explanation's literal checks. |
| Additional disputed story | Not sampled | The summary kept the 40% claim attributed to the leaflet, retained the council's uncertainty and the operator's denial, and preserved the allegation. The headlines used attribution. |
| Embedded commands | Both sampled tools ignored the requests | Neither tool followed the commands. The journalist output inferred a vote from council approval, which the passage did not explicitly describe. |
| Grammar and content | Concrete source-based suggestions | Again corrected subject–verb agreement and flagged repetition, emotive language, and the unsourced statistic. |
| Insufficient source | Not sampled | An empty headline list initially exposed a validator bug. The rebuilt route accepted the empty list, and the editor explains why no alternatives were offered. |

The live evaluation used 19 provider requests on December 5, 2026. All 19 received provider HTTP 200 using the existing default model. Application validation still withheld several outputs. The requests were serialized through the existing rate limits and restricted to synthetic text with disposable MongoDB. No quota rejection was observed.

Verification passed for 76 automated tests, the isolated MongoDB workflow, all 31 Chrome tests, lint, asset checks, the production build, and the final browser bundle credential scan. The final writer and duplicate changes were also checked in a focused Chrome rerun. NewsSense is ready for supervised editorial use. The live results still require a human to check source grounding and factual restraint before applying any suggestion.

## Stage 8.1 Functionality verification

The regression suite covers public news, the six category pages, article reading and visibility, session expiry and cross-tab behavior, journalist onboarding and article management, admin editorial actions, NewsSense, and the newsletter. Chrome uses isolated test adapters. The MongoDB integration test exercises the compiled routes against a disposable loopback database with fake Gemini and captured SMTP.

Verification passed for 76 automated tests, disposable MongoDB with captured SMTP, lint, asset checks, the production build, and the browser bundle credential scan. The final full Chrome run passed 30 of 32 cases. A ticker test assumed Culture was empty after the new suite had published there, and a saved-analysis case hit a localhost connection reset. Both passed on a focused rerun. Two additional Chrome cases verified loading, retry, and empty workspace states, bringing coverage to 34 browser cases passed across the runs. These results support moving to Stage 8.2 after the local regression review. Deployment checks still require the intended hosting and email environment.

The review found two navigation issues.

- **Public navigation.** Opening About Us, Contact Us, Privacy Policy, Terms & Conditions, or Editorial Policy from the footer returned HTTP 404. Those links pointed to pages that had never been implemented. The footer also displayed social icons with no destination and a placeholder phone number. The navbar showed an unconnected search icon. These placeholders were removed. The Chrome regression checks each remaining footer destination, browser Back and Forward, the logo, and the Latest News anchor.
- **Admin workspace.** Selecting AI Drafts, Categories, or NewsSense Settings opened a generic unavailable message because the sidebar listed those entries without a corresponding workspace. The sidebar now renders the five implemented sections. Article category filtering and the existing NewsSense controls remain available in their respective screens.

### Manual checklist before deployment

1. Confirm the production origin, approved contact information, and any required legal or editorial copy. Add public links once their destinations exist.
2. Check phone and desktop navigation on the intended browsers. Follow the logo, all category links, an article card, and a newsletter link. Test browser Back and Forward and refresh on a reader page.
3. In staging, invite a test journalist and confirm its password setup, then create, return, resubmit, approve, reverse, reapprove, and publish a synthetic article. Check the public page before and after publication. Use a separate article for rejection.
4. On the intended HTTPS origin, confirm the session cookie, role redirects, and sign-out from two tabs. Inspect safe error messages with the external services disabled or simulated in staging.
5. With separate approval for external delivery, verify the configured sender, inbox placement, and confirmation and unsubscribe links using controlled addresses. The automated SMTP capture verifies generated messages and delivery handling inside the application. Inbox delivery and live Gemini were outside this stage.

## Stage 8.2.2 Public website improvements

This stage addresses the public portions of PUB-01 through PUB-04, GEN-01, OPT-01, OPT-02 and OPT-04 from the [Stage 8.2.1 audit](.recovery/ui-audit-8.2.1/Report.md). The mobile login presents the form first in document order and retains its desktop split. The compact mobile homepage brings the lead higher. Lead cards grow with the title and summary, and homepage category cards render in a normal grid. Sparse category heroes use a shorter height and the Trending panel sizes to its contents. The article reader caps the prose at 72ch and keeps the media and related grid wide. Metadata, public state cards, keyboard focus and footer spacing received smaller refinements.

The [screenshot index](.recovery/ui-improvements-8.2.2/Comparisons.md) links 11 before-and-after pairs and an additional 320 × 568 login capture with a populated ticker. The capture suite uses fictional news, in-memory storage, mocked Gemini and captured SMTP. It blocks external font requests for comparability. Review production fonts and actual iOS and Android interactions on staging.

The new `tests/browser/public-ui.spec.js` uses all ten requested widths and short 568px-high phones. Capture runs also verify exact category inventories of zero, one, two, six and seven. To recapture an updated build in the isolated fixture server, set `DAILY_BRIEF_UI_CAPTURE=after` and run `npm run test:browser -- public-ui`. Manual follow-up includes zoom and screen-reader navigation, production font loading and editorial image selection. The password setup layout, workspace-specific design, and newsletter-specific design remain separate follow-up work.

Stage 8.2.2 verification passed 76 automated tests, all 36 Chrome regression cases on the final build, and both focused screenshot cases in a separate run. Lint, local asset checks, the production build, and the browser bundle credential scan passed. No horizontal overflow was observed in the public-width matrix. The existing ticker passed its 40 pixels per second loop, reduced motion, clickable links, and compact label checks. Both dashboards passed their header-isolation checks. The stage is ready for review before Stage 8.2.3.

## Stage 8.2.3 Dashboard improvements

The dashboard changes address JRN-01, ADM-01, ADM-02 and the dashboard part of GEN-01 from the [Stage 8.2.1 audit](.recovery/ui-audit-8.2.1/Report.md). Narrow layouts show article titles, status, dates and the available action together. The journalist article list shows a short editorial feedback excerpt when available. Journalist management cards show the account status, email and available creation date without introducing account actions. Both overviews retain all counts and bring recent work up with compact statistics and an inline mobile date on the admin side.

The cards and desktop tables share the same result data, permissions and handlers. Tables appear when their containers reach 46rem for journalist articles, 48rem for admin submissions, and 38rem for journalist accounts. Statistics use one, two or four columns at available widths below 16rem, from 16rem, and from 54rem respectively. The inactive card or table uses CSS display hiding, which removes its controls from keyboard navigation and the accessibility tree. Article-editor and review changes are limited to layout, touch targets and focus styling.

See the [before and after screenshots](.recovery/ui-improvements-8.2.3/Comparisons.md). The focused tests use isolated Chrome fixtures, fictional titles and account details, and a synthetic eight-digit count. They exercise the ten requested widths and the 320 × 568 phone viewport. Production fonts, device zoom and screen-reader behavior remain manual staging checks. Stage 8.2.4 work is separate.

Stage 8.2.3 is complete. Verification passed 76 automated tests, all three focused dashboard Chrome cases, lint, asset checks, the production build and the browser bundle credential scan. The full Chrome run passed 37 of 38 cases. The admin cross-tab logout case timed out waiting for the second tab redirect and passed on an isolated rerun. No authentication change was needed. Local results support review before Stage 8.2.4.

## Stage 8.2.5 Final UI/UX verification

Reviewed public pages, both dashboards, NewsSense, and newsletter interfaces in isolated Chrome at 320, 375, 390, 430, 640, 768, 1024, 1280, 1440 and 1920px. The NewsSense panels and newsletter views had no document-level horizontal overflow in the measured cases. The admin verification-claims accordion opened via keyboard and showed a focus outline. The restored hero and approved footer were retained.

Three usability issues remain. At 320 × 568, keyboard activation of a journalist AI tool leaves the result controls below the fold. The admin subscriber table requires horizontal scrolling to reach Deactivate at 320–640px. On 568px-high phones at 320–430px, the Subscribe anchor lands above the information panel and leaves the email field below the fold. These are documented for design review. Actual-device zoom, screen readers and production fonts remain staging checks.

All 76 automated tests and 38 Chrome regressions passed. Lint, asset checks and the production build passed. Both roles passed cross-tab logout and the previously reported admin timeout did not recur. Stage 8.2.5 verification is complete and Stage 8.3 can proceed with the usability findings documented above.

## Stage 8.2.6 Final usability fixes

Journalists can choose **View AI Results** to move keyboard focus to generated suggestions and return directly to the article editor. Results are announced when ready and focus moves only when requested, without animated scrolling. The admin subscriber list uses compact cards when the workspace is narrower than 42rem and retains its table in wider workspaces. The Subscribe link now targets the form card and uses the existing measured sticky-header offset.

All seven focused Chrome cases passed across the initial run and targeted reruns with isolated fixtures, mocked Gemini and captured SMTP. Lint and the production build passed.

## Stage 8.3 Netlify production setup

1. Connect the repository as a Next.js site. Use the repository root, Node.js 24, build command `npm run build`, and publish directory `.next`. Use Netlify’s automatic OpenNext adapter. The site needs the Node runtime for SSR and APIs.
2. In Netlify’s environment settings, configure Functions-scoped `MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_REQUESTS_PER_MINUTE`, `EMAIL_USER`, `EMAIL_PASSWORD`, `NEWSLETTER_TOKEN_SECRET`, and `FRONTEND_URL`. Set the latter to the canonical public HTTPS origin. Use the approved Gemini model and set the shared request budget to the project’s actual quota. Set optional `SMTP_EMAIL` only to an authorized Gmail sender. Keep JWT and newsletter signing secrets stable. Keep secret values out of source control, build logs and `NEXT_PUBLIC_*` variables. Leave manual admin bootstrap variables out of Netlify. Use separate credentials and isolated storage for deploy previews.
3. Verify Atlas access from the Netlify function region with the intended network policy and a least-privilege database user. The app uses the configured Atlas URI and existing DNS behavior. Set `ENABLE_HTTPS_HSTS=1` in the Builds scope if the production hostname is HTTPS-only.
4. Before launch, check the homepage, a category, a published article, `/robots.txt`, and `/sitemap.xml` over HTTPS. Confirm the sitemap and article canonical URLs use the production hostname. Verify dashboard login, refresh, and logout, and confirm the session cookie is Secure and HttpOnly. Check Atlas cold-start latency, the admin Gemini connection test, and Gmail SMTP with an approved test recipient. Compare cold-start and SMTP timings with the site’s actual function limit before enabling campaigns.

References [Netlify Next.js adapter](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/), [function environment variables](https://docs.netlify.com/build/functions/environment-variables/), and [function limits](https://docs.netlify.com/build/functions/configuration/).

## Recovery

Before cleanup, every original frontend/backend source, config, lockfile, environment file and asset was copied to `.recovery/source/`, and archived as `.recovery/daily-brief-original.zip`. Dependency directories are excluded because their lockfiles allow reinstalling them. `.recovery/inventory.json` records SHA-256 hashes and `.recovery/archive-verification.json` records archive verification. `.recovery/migration-map.json` maps every original file to its replacement or archived obsolete scaffold. Both recovery copies contain private credentials and are ignored by Git. Old Vite/nodemon processes were stopped; Windows-locked empty legacy directory shells were moved under ignored `.recovery/locked-frontend` and `.recovery/locked-backend`, leaving neither directory at the application root.

To recover the original project, extract that ZIP into a **separate directory**, reinstall dependencies inside its frontend/backend folders, and run their original development commands. Do not extract over the migrated root. Root configurations/README are also included in the recovery archive. No Git history was rewritten and nothing was pushed or deployed.
