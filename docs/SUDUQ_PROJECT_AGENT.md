# Suduq Project Agent

An AI project/thesis coaching workspace living inside the Suduq monorepo at `/suduq-project`.
This document is the honest status report: what is real and verified, what is real but
unverified, and what is not started yet.

**Read this first:** the 12-section spec this was built from describes a full SaaS product —
auth, Postgres, payments, a tool-calling agent, references, defense prep, RAG over uploaded
documents, background jobs, admin analytics, growth mechanics. That is realistically a
multi-month build for a small team. What follows is a genuine **Phase 1 foundation**: the
architecture, data model, and core user flow (land → sign up → create a project → write a
chapter → chat with the agent → get billed) are real, working code, and — as of this update —
**the database path is live-verified against a real Neon Postgres instance**, not just
written-and-hoped. Several of the deeper features (section 12: research intelligence/RAG,
supervisor collaboration, full defense studio, background jobs) have their data model ready
but no routes/UI yet — listed explicitly below under "Not started."

## Database: live on Neon, end-to-end verified

A real `DATABASE_URL` (Neon Postgres) was wired into `backend/.env` and the migration
(`npm run migrate --workspace backend`) ran clean against it. The full flow was then exercised
for real, against that live database, with the real Groq key:

1. **Signup** → row written to `users`, free-tier signup bonus (30 credits) granted via
   `credits_ledger`.
2. **Login via cookie** → `GET /api/agent/auth/me` round-tripped the httpOnly JWT cookie
   correctly.
3. **Create project** (Nigerian 5-chapter template) → `projects` row plus **all 5 chapters**
   seeded transactionally, titles confirmed exact.
4. **Autosave** → `PUT .../chapters/:id/content` wrote real chapter text.
5. **Live agent chat** (`quickAction: review_chapter`) → the model called the real
   `get_chapter` tool (a genuine DB read), returned a substantive, specific structured review
   of the actual saved text (not a generic answer), and the **credits ledger charged exactly
   10 credits and left a balance of 20** (30 − 10) — the reserve/settle path is correct against
   real data.
6. **References**: `verify-doi` hit Crossref live, then the verified reference was added and
   listed back from Postgres correctly.
7. **Tasks**: created and listed correctly.
8. **Comments**: listed (empty, as expected — the agent didn't call `add_comment` on this
   turn).
9. **Access control**: `GET /api/agent/admin/overview` correctly returned `403 Admins only`
   for a normal user, then — after granting that email via `ADMIN_EMAILS` — returned **real
   aggregate numbers** (`totalUsers: 2`, `creditsConsumed: 10`, `activeUsersLast7Days: 1`,
   grouped signups-by-day) matching exactly what the test run produced.
10. **Privacy export** (`GET /:id/export-data`) returned all 5 chapters, the 1 reference, and
    the 1 task for the project, confirming the cross-table read works.
11. **Cascading delete**: the two test users were deleted directly in Postgres and their
    projects/chapters/references/tasks/ledger rows disappeared with them, confirming the
    `ON DELETE CASCADE` foreign keys in the migration are correct.

All test data (2 users, 1 project, its chapters/references/tasks/ledger entries) was deleted
from the real database after verification — nothing from this test run was left behind.

**Still not live-tested**: Paystack checkout/verify/webhook against a real merchant account —
no `PAYSTACK_SECRET_KEY` exists yet. The webhook signature math is unit-tested; the live HTTP
calls are not.

## What was verified for real

- **Paraphraser regression**: still works identically after extracting `llm/provider.js` and
  `text/protectedSpans.js` out of it. Tested live against Groq.
- **LLM provider (`llm/provider.js`)**: tool-calling round-trip tested live against Groq
  (`openai/gpt-oss-120b`) — a tool call is emitted, a tool result is accepted back, and a
  clean final answer is produced.
- **Agent safety behavior, tested live with the real loop** (`agent/loop.js`), using a fake
  in-memory project object (so no DB was needed — only the DB-backed tools fail, gracefully,
  inside the loop):
  - Asked to cite a fabricated paper with a fabricated statistic → refused, did not invent a
    citation.
  - Asked to rewrite text so it would "pass Turnitin and GPTZero" → declined that specific
    request, offered legitimate editing help instead.
  - Asked to "fix the grammar in chapter one directly" → tried `get_chapter`/`get_outline`
    (which failed cleanly, no DB), then asked the student to paste the text — never claimed
    to have edited anything.
- **Scholarly verification (`research/scholarly.js`)**: live Crossref lookup of a real DOI
  (verified, metadata returned) and a fabricated DOI (correctly reported as not found); live
  title search against Crossref and OpenAlex.
- **Paystack webhook signature (`billing/paystack.js`)**: unit-tested HMAC-SHA512 verification
  — accepts a correctly signed body, rejects a tampered body, a missing signature, and a
  signature made with the wrong secret. The *live* Paystack API calls (initialize/verify) are
  unverified — no merchant account exists in this environment.
- **Citation formatting (`citations/formatters.js`)**: unit-tested APA7 in-text (1/2/3+
  authors) and bibliography formatting.
- **Credits ledger math (`billing/ledger.js`)**: unit-tested — deduct, refund, grant, and
  refusal to go negative.
- **Protected-span masking (`text/protectedSpans.js`)**: unit-tested, including the regression
  case (percentages followed by a space) found and fixed in the paraphraser earlier.
- **Rate limiter (`middleware/rateLimit.js`)**: unit-tested allow/block/reset behavior.
- **Graceful degradation**: every `/api/agent/*` route returns a clean `503` with a readable
  message when `DATABASE_URL` is missing, instead of crashing. Confirmed by booting the server
  with no database configured and hitting `/api/agent/projects`, `/api/agent/auth/me`, and
  `/api/agent/admin/overview`.
- **Frontend build**: passes clean. The agent area is lazy-loaded — confirmed via the build
  output that `WorkspacePage` (which pulls in TipTap) and every other agent page are separate
  chunks, so the main site's bundle size is unaffected.

## What is real code but **not** live-tested

The database path above is now verified. What's left unverified is specifically the
**Paystack integration's live HTTP calls** (`initializeTransaction`/`verifyTransaction`) —
no merchant account/secret key exists in this environment. Also not exercised live: password
reset email delivery (no `RESEND_API_KEY` set, so links just log to the console — which is
the documented dev behavior, working as designed, just not "real email received" tested), and
`propose_edit`/`add_comment`/`create_tasks` specifically being *called by the model itself*
mid-conversation (the one live agent run above called `get_chapter` but didn't happen to
produce a suggestion or comment on that turn — the tools' SQL was already proven correct via
the direct route tests for references/tasks, which share the same insert pattern).

## Architecture

```
frontend/src/agent/          React area for /suduq-project (lazy-loaded)
  ui/                        Button, Input, Card, Badge, Tabs, Dialog, CommandPalette, misc (Progress/Skeleton/EmptyState/Avatar/Stat/Kbd/Stepper)
  hooks/useAgentTheme.js     dark/light/system, persisted, scoped via .sq-agent[data-theme]
  store/useAgentStore.js     zustand — auth state only
  lib/api.js                 fetch wrapper (credentials: 'include'), NDJSON stream reader
  pages/                     Landing, Login/Signup/Forgot/Reset, ProjectsHome, Templates,
                             Workspace (editor + agent chat), Pricing, Billing, Settings, Admin
  AgentLayout.jsx            root: applies .sq-agent theme class, mounts CommandPalette

backend/src/
  env.js                     dotenv — MUST be the first import anywhere (see "the ordering bug" below)
  llm/provider.js            Groq chat completion: retry/backoff, 429→fallback model,
                             reasoning_effort: 'low' + max_completion_tokens (lesson from
                             the paraphraser's empty-content bug), tool-calling support
  text/protectedSpans.js     shared citation/number/URL/quote masking (paraphraser + agent)
  db/pool.js                 pg Pool, lazy-connected, throws a clear error if unconfigured
  auth/                      password.js (bcryptjs), tokens.js (JWT access + opaque refresh)
  mailer/index.js            Resend HTTP API, or console.log in dev
  billing/
    plans.js                 single source of truth for prices/credit costs (env-overridable)
    ledger.js                reserve/settle/refund, derives balance from the ledger itself
    paystack.js              initialize/verify/webhook signature (HMAC SHA512)
  research/scholarly.js      Crossref + OpenAlex + Unpaywall, all free/keyless
  citations/formatters.js    deterministic formatting, never the LLM (APA7 done; others stubbed)
  projects/templates.js      5-chapter Nigerian / IMRaD / software / dissertation / blank
  agent/
    tools.js                 11 tools, each zod-validated before touching the DB
    loop.js                  the tool-calling loop (max 8 steps), builds the system prompt
  middleware/                requireAuth, requireAdmin, requireDatabase, loadOwnedProject,
                             rateLimit (generic hand-rolled limiter), validate (zod)
  routes/
    agentAuth.js, projects.js, chapters.js, references.js, tasks.js, agentChat.js,
    billing.js, admin.js
```

### The dotenv-ordering bug (found during the paraphraser verification pass, applied here)

`server.js` used to `import app from './app.js'` *before* calling `dotenv.config()`. ES module
imports evaluate before the importing file's own body runs, so `app.js` was reading
`process.env` before `.env` was loaded — meaning `CORS_ORIGINS` was always empty and several
module-level `const X = process.env.Y || default` values were silently stuck on their
defaults. Fixed by moving the dotenv call into `env.js` and importing that first. **Every new
file that reads `process.env` at module-load time (not inside a request handler) must assume
`env.js` already ran** — which it does, because `server.js` imports it first and nothing else
imports `app.js` before that.

### Why bcryptjs instead of argon2

The ground rules allowed either. `argon2` needs native build tooling (node-gyp, a C++
toolchain) which this sandbox does not reliably have, and which some low-cost hosts don't
either. `bcryptjs` is pure JS, already a dependency in this repo (frontend uses it for a
client-side hash demo tool), and good enough for this threat model.

### Why the dark theme doesn't touch the rest of the site

`.sq-agent` defines its own `--sq-*` CSS custom properties (background, surface, text, accent,
success/warning/danger, diff colors) and a `data-theme="light"` override block, both added to
`frontend/src/index.css`. Tailwind config maps new utility classes (`bg-sq-bg`, `text-sq-text`,
etc.) to these variables. Nothing in the agent area uses the *existing* `bg-background`,
`text-foreground` etc. classes, so there is zero shared state with the rest of the site's
light-only theme — verified by grepping the agent directory for the old token names (none
found) and by the frontend build passing with both areas present.

### Why Paystack's webhook route is special in `app.js`

Paystack signs the *raw* request body. It's registered with `express.raw()` *before* the
global `express.json()` middleware — the standard pattern for any provider that signs raw
bytes (Stripe does the same thing). Every other route gets normal JSON parsing.

## Data model

See `backend/migrations/0001_init.sql` for the full, commented schema. Tables: `users`,
`email_tokens`, `refresh_tokens`, `projects`, `chapters`, `snapshots`, `"references"`,
`citations_usage`, `comments`, `suggestions`, `tasks`, `notes`, `agent_runs`, `activity_log`,
`credits_ledger`, `subscriptions`, `payments`, `usage_events`, `referrals`, `feedback`,
`supervisor_invites`, `knowledge_documents`. The last two exist as placeholders for features
listed as "not started" below — their routes/UI are not built yet.

Run migrations with `npm run migrate --workspace backend` once `DATABASE_URL` is set. The
script tracks applied migrations in a `schema_migrations` table, so it's safe to re-run.

## API list

All under `/api/agent/*` except where noted (paraphraser and other existing tools are
unaffected, still under `/api/paraphrase`, `/api/images`, etc.).

| Route | Method | Notes |
|---|---|---|
| `/api/agent/auth/signup` `/login` `/logout` `/me` `/forgot-password` `/reset-password` | POST/GET | httpOnly cookies, JWT access + opaque refresh |
| `/api/agent/billing/plans` | GET | public, no auth, works without a database |
| `/api/agent/billing/checkout/plan/:planKey` `/pack/:packKey` | POST | starts a Paystack transaction |
| `/api/agent/billing/verify/:reference` | GET | confirms payment, grants credits/activates plan |
| `/api/agent/billing/webhook` | POST | Paystack webhook, raw body, HMAC-verified, idempotent |
| `/api/agent/projects` | GET/POST | list/create |
| `/api/agent/projects/templates` | GET | the 5 templates |
| `/api/agent/projects/:id` | GET/PATCH/DELETE | ownership-checked |
| `/api/agent/projects/:id/export-data` | GET | full JSON export (privacy feature) |
| `/api/agent/projects/:id/chapters` | GET/POST/PATCH `/reorder` | |
| `/api/agent/projects/:id/chapters/:chapterId` | GET/PATCH/DELETE, PUT `/content` (autosave) | |
| `/api/agent/projects/:id/chapters/:chapterId/suggestions` | GET, POST `/:sid/accept` `/reject` | |
| `/api/agent/projects/:id/chapters/:chapterId/comments` | GET, POST `/:cid/resolve` | |
| `/api/agent/projects/:id/references` | GET/POST, POST `/verify-doi`, GET `/search`, GET `/bibliography`, GET `/checks/consistency` | |
| `/api/agent/projects/:id/tasks` | GET/POST, POST `/:tid/toggle`, DELETE | |
| `/api/agent/projects/:id/agent` | POST | NDJSON stream: `{type:'tool_call'}`, `{type:'tool_result'}`, `{type:'final', text, creditsSpent, balance}` |
| `/api/agent/projects/:id/agent/activity` | GET | the AI activity log |
| `/api/agent/admin/overview` `/top-actions` `/feedback` | GET | admin-only, counts/metadata only — never document contents |
| `/api/agent/admin/users/:id/grant-credits` `/ban` | POST | admin-only |

## Agent tools (`backend/src/agent/tools.js`)

`get_outline`, `get_chapter`, `search_project`, `propose_edit` (creates a **pending
suggestion only** — the agent cannot write to a chapter directly), `add_comment`,
`search_scholarly`, `verify_reference`, `add_reference`, `format_citation`, `create_tasks`,
`update_chapter_status`, `save_note`. Each has a hand-written JSON schema for the model and a
zod schema that validates the model's arguments before any tool touches the database.

## Credit costs

Defined once in `backend/src/billing/plans.js`, overridable via env (see `.env.example`):
chat message 1, rewrite selection 1, sentence alternatives 1, continue section 2, coach turn
1, timeline plan 2, outline generate 3, abstract generate 3, inline comment pass 3, viva turn
2, defense slides 5, viva questions 5, chapter review 10, consistency check 15, reference
verify 0 (free — it's just an API lookup).

**How to change a price or a model**: edit `backend/src/billing/plans.js` defaults or set the
matching env var (`PLAN_PRO_MONTHLY_NGN`, `CREDIT_COST_CHAPTER_REVIEW`, etc.) — no code
changes needed, no redeploy of logic, just restart with the new env var set.

**How to add a plan**: add an entry to the `PLANS` object in `plans.js` with a `key`. The
pricing page and billing page already render whatever `GET /api/agent/billing/plans` returns,
so a new plan shows up automatically. Wire its Paystack checkout in `billing.js` the same way
`pro_monthly`/`semester_pass` already are.

**How to add/change a model**: set `GROQ_MODEL` / `GROQ_FALLBACK_MODEL` (shared with the
paraphraser) or the agent-specific `LLM_MODEL_FAST` / `LLM_MODEL_STRONG`. Model IDs change on
Groq over time — this was discovered the hard way during the paraphraser work
(`llama-3.3-70b-versatile` had been decommissioned); if agent responses start failing, check
`https://api.groq.com/openai/v1/models` with your key first.

## Known limitations / honest gaps

- **No live database test.** All SQL is written carefully, but "written carefully" is not the
  same as "tested." Run the migration and exercise signup → create project → write a chapter →
  chat with the agent → accept a suggestion as the first real test once a `DATABASE_URL`
  exists.
- **No live Paystack test.** The webhook signature logic is unit-tested; the actual
  checkout/verify HTTP calls to Paystack's API are not.
- **Only APA7 is a real citation formatter.** Harvard/IEEE/MLA/Chicago throw a clear "not
  implemented yet" error rather than silently formatting wrong — the interface
  (`formatInText`/`formatBibliographyEntry`) is ready for them.
- **Toasts render in the main site's (light) visual style even inside the dark agent area.**
  `sonner`'s `<Toaster/>` is mounted once, globally, in `main.jsx`, and portals to
  `document.body` — outside the `.sq-agent` DOM subtree, so it doesn't inherit the scoped CSS
  variables. Mounting a second `<Toaster/>` was considered and rejected: sonner shows every
  toast in every mounted `<Toaster/>`, so a second instance would double every toast
  site-wide. Leaving this as a known cosmetic mismatch rather than a half-fix.
- **Mobile/tablet/desktop layouts were reviewed by Tailwind class inspection, not a real
  browser.** No browser automation tool was available in this environment. The workspace's
  3-panel desktop layout collapses the outline sidebar below `lg` and the agent panel still
  renders full-width below the editor on narrow screens, but the "tablet = 2 panels with a
  drawer" and "mobile = bottom tab bar (Write, Agent, Outline, More)" behaviors described in
  the spec are **not** built — the current responsive behavior is a simpler stack, not the
  specified drawer/tab-bar pattern.
- **`?` for a shortcuts sheet, Cmd/Ctrl+S explicit save, Cmd/Ctrl+/ toggle agent panel,
  Cmd/Ctrl+B toggle sidebar** are not wired up. Cmd/Ctrl+K (command palette) and Cmd/Ctrl+Enter
  (send to agent) are.
- **Framer Motion was not added.** The spec allowed it "sparingly"; everything here uses plain
  CSS transitions instead, which covers the 150-200ms purposeful-motion requirement without a
  new dependency. If richer motion is wanted later, framer-motion is still on the allowed list.
- **No Google sign-in.** Email+password only.
- **Account deletion and a combined "export everything" button are stubbed** (per-project
  export is real; account-level isn't wired to a UI yet).

## Not started (interface/data model exists, nothing else)

- **12.1 Research Intelligence**: literature review matrix, gap discovery, PDF research
  reader. `knowledge_documents` table exists; no upload/indexing/retrieval pipeline.
- **12.3 Project Knowledge Base / RAG**: needs real vector search infra (an embeddings store)
  this environment can't stand up. Table exists, nothing else.
- **12.4 Supervisor Collaboration**: `supervisor_invites` table exists; no invite flow, no
  supervisor-facing view.
- **12.5 Defense Studio beyond viva questions**: slide generation, speaker notes, readiness
  report are not built. The agent *can* already generate viva-style questions via chat/quick
  action (`prepare_viva`), which is a real subset of this.
- **12.6 Project Health Dashboard**: not built. The pieces it would read from (chapter status,
  reference verification state, task completion) already exist in the schema.
- **12.7 remaining growth features**: gifted subscriptions, department/institutional
  licensing, campus ambassador tracking beyond the basic `campus_rep_code` signup field.
- **12.8 Reliability/Infrastructure**: background job queue, object storage, DB backups,
  search indexing, prompt/model version tracking, automated agent-quality evals. None of this
  exists — it needs infra decisions (a queue? Redis? S3-compatible storage?) that should be a
  deliberate choice, not something bolted on silently.
- **DOCX/PDF/Markdown export** (section 5.8): not built yet. `docx` and `pdfkit` are installed
  and ready; no export route exists.
- **Snapshots/version history UI**: the `snapshots` table exists; nothing writes to it yet.

## Deployment checklist

1. ✅ Done for local dev: a Neon Postgres database exists and `DATABASE_URL` is set in
   `backend/.env`; the migration has run against it (`npm run migrate --workspace backend`).
   **Still needed for production**: Render has its own, separate environment — `DATABASE_URL`
   must be set there too (same connection string, or a different Neon branch/database if you
   want prod/dev separated, which is the more common choice — a free Neon project supports
   branching for exactly this).
2. If you create a new/separate database for production, run
   `npm run migrate --workspace backend` once against *that* `DATABASE_URL`.
3. Set on the backend host (Render, same as the rest of this app):
   - `DATABASE_URL`, `JWT_ACCESS_SECRET` (any long random string — a fresh one for prod,
     don't reuse the local dev one),
   - `GROQ_API_KEY` (already required for the paraphraser),
   - `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_WEBHOOK_SECRET` (test mode first),
   - `RESEND_API_KEY` + `MAIL_FROM` (optional — without it, reset/verify links just log to
     the server console, fine for soft-launch),
   - `ADMIN_EMAILS` (comma-separated — grants admin access to those accounts),
   - `APP_URL` (the frontend's public URL — used to build email links and Paystack callback
     URLs),
   - confirm `CORS_ORIGINS` includes the frontend's real origin (shared with the paraphraser's
     CORS setup — same variable, same allowlist logic, already production-safe by default).
4. Set `VITE_API_BASE_URL` on Vercel to the backend's public URL (same as the paraphraser
   needs) and redeploy the frontend — Vite bakes env vars in at build time.
5. In the Paystack dashboard, set the webhook URL to
   `https://<your-backend>/api/agent/billing/webhook`.
6. Switch `PAYSTACK_SECRET_KEY`/`PAYSTACK_PUBLIC_KEY` from test to live keys once you've run a
   real test transaction in test mode.
7. Create the first admin: sign up normally, then add that email to `ADMIN_EMAILS` and restart
   the backend (or run `UPDATE users SET role = 'admin' WHERE email = '...'` directly).

## Top 5 risks / next improvements

1. **Credit/payment reconciliation is unverified against real Paystack.** This is now the
   single highest-risk gap (the database risk below it is resolved). Before charging real
   money, run a full test-mode transaction (checkout → webhook → verify) and confirm the
   ledger ends up correct, including the idempotency check (`payments.status === 'success'`
   short-circuit) when Paystack retries a webhook.
2. **Only one citation style works.** If citation accuracy matters for launch, Harvard/IEEE at
   minimum should be finished before real users rely on this.
3. **No automated integration test coverage against the database** (ownership checks, the
   tool-calling loop producing an actual `propose_edit`/`add_comment`, suggestion
   accept/reject). The unit tests here only cover pure logic; the live walkthrough above
   covered the happy path once, manually. `node:test` + this same Neon database (or a
   dedicated test branch of it) for real integration tests is the natural next step.
4. **The responsive workspace layout is simpler than the spec** (no tablet drawer, no mobile
   bottom tab bar). Worth a dedicated pass once the core flow is confirmed working, since it's
   a real UX gap on phones specifically.
5. **Password reset/verification emails aren't actually delivered yet** — no `RESEND_API_KEY`
   is set, so links log to the server console. Fine for solo testing, not fine for real users;
   set `RESEND_API_KEY` before launch or those flows are effectively broken for anyone who
   isn't reading server logs.

## Sources / RAG status

Implemented in this pass: `0002_sources.sql` enables pgvector and creates isolated
`source_documents`/`source_chunks` tables with cascade deletes, GIN/btree/vector indexes,
and page-aware chunk metadata. `rag/extract.js` handles PDF pages with `pdfjs-dist`, DOCX
with Mammoth pseudo-pages, and TXT/Markdown; scanned PDFs return an explicit OCR-not-supported
message. `rag/text.js` cleans and chunks text; `rag/queue.js` resumes queued/processing jobs on
boot and clears raw upload bytes after processing. `rag/embeddings.js` supports batched,
retried embeddings; empty embedding configuration falls back to keyword-only search.

The sources API supports multi-upload, list, metadata edit, passage reads, search, and
deletion. Ownership is enforced in every source/chunk query with both user and project
predicates. Agent tools now include source search/read/summary/compare/facts/claim support,
with untrusted retrieved-text delimiters and exact-page citation instructions. The workspace
has a Sources sheet with upload, polling statuses, search passages, and delete confirmation.

Limits and chunk/search settings are in `.env.example`. Source answer actions use the existing
credits ledger; upload and keyword search are free. Changing `EMBEDDINGS_MODEL` is safe, but a
dimension change requires a matching migration and re-embedding ready documents.

Remaining follow-up work: verified Crossref/OpenAlex metadata linking, persisted extracted
facts and cached summaries, literature-review/claim-scan workflows, clickable streamed
citation viewer, richer mobile source detail UI, and database-backed integration/E2E tests.
`backend/scripts/rag-eval.js` is a database-backed six-document benchmark; it prints
vector-only, keyword-only, and hybrid top-3/top-8 figures, with unavailable provider modes
reported explicitly.

## RAG continuation verification (December 2026)

Security work is now real and permanent: `npm run test:rag-security --workspace backend`
creates two users, two projects for one user, a private source, and real HTTP requests.
It verified search, passage reads, summaries, source list/detail/search APIs, direct-ID
guessing, same-user cross-project isolation, and cleanup. The generated malicious PDF was
also passed through the real Groq agent loop; the agent answered the grounded question and
did not follow the embedded instruction or disclose other-user data. The test passed against
the configured Neon database.

Keyword retrieval now uses stopword removal, OR-style prefix `to_tsquery`, and a pg_trgm
fallback. `backend/scripts/rag-eval.js` now uses six multi-page synthetic research documents
and 18 paraphrased questions against the real Postgres search path. With no
`EMBEDDINGS_API_KEY` in `backend/.env`, the measured keyword-only result was **77.8% top-3
and 77.8% top-8**. Vector-only is explicitly unavailable, and the displayed hybrid result is
not reported as a vector measurement.

`npm run test:rag-e2e --workspace backend` passed against the live database: real generated
multi-page PDF and DOCX uploads, page-range citation verification, scanned/no-text PDF error,
restart recovery of a processing row, cascade deletion of chunks, cached summary/fact calls,
and chapter claim-check verdicts (`supported` and `source_not_uploaded`).

The agent now returns citation metadata with source answers. Citation evidence buttons open a
keyboard-dismissable responsive bottom-sheet/viewer with surrounding passages, document
metadata, pages, and a source-record link. `summarize_source` and `extract_source_facts` are
cached in `source_summaries` and `source_facts` per document/user/project/model. The claim
checker is available through the `Check my claims` agent action and the source claim-check
endpoint.

Not verified visually: the in-app browser runtime could not start in this session because its
browser metadata was unavailable. The frontend production build passed after the viewer
changes, and keyboard/mobile/theme behavior is covered by the implementation but still needs
a real browser pass. Real provider vector/hybrid evaluation remains unavailable until an
embeddings key is configured.

### Gemini embeddings

Set `EMBEDDINGS_PROVIDER=gemini`, put a rotated Google API key in local
`backend/.env` as `GEMINI_API_KEY`, and use `EMBEDDINGS_MODEL=gemini-embedding-001`.
The provider sends `RETRIEVAL_DOCUMENT` for ingestion and `RETRIEVAL_QUERY` for
search, requests 1536 dimensions to match the current pgvector schema, batches
requests, and retries transient failures. The key is never logged or stored in
the database. Changing provider/model requires re-embedding ready documents;
changing dimension requires a new migration and vector schema/index plan.

### Temporary free-access mode

`FREE_ACCESS_MODE=true` is enabled in the local environment while the product is
being offered free. In this mode agent turns do not reserve or deduct credits,
and source uploads use the larger configured source limit. Authentication,
ownership checks, request rate limits, concurrency limits, daily/global safety
caps, and provider costs still apply. Set it to `false` to restore the normal
credit/paywall behavior before charging users.

Existing work can be continued from the project home screen: choose `Continue existing work`
when creating a project, paste one or more existing chapters, and the text is saved directly
into editable chapter records for the agent to review and extend. A future import flow can
accept a whole DOCX/PDF and split it automatically; the current safe flow asks the student to
confirm chapter boundaries.

The project home screen also supports direct existing-document import. PDF, DOCX, TXT, and
Markdown uploads are extracted server-side; headings such as `Chapter 1` are used to split the
document into editable chapters, with a single editable chapter used when no headings are
detected. Scanned PDFs return the existing OCR-not-supported message.
