# Project Guide

@AGENTS.md

Starter codebase for simple sites: landing page, sign-up with SePay bank-transfer payment,
a minimal user dashboard, and a minimal admin area (stats, order list, settings).

Stack: Next.js (App Router) + TypeScript + Tailwind, Firebase Auth + Firestore,
Resend email, Telegram messages, Cloudflare Worker cron, hosted on Vercel.
Use **pnpm** only; never npm or yarn. Node 26 (`.nvmrc`, also the nvm default). Non-interactive
shells may not load nvm, so run `source ~/.nvm/nvm.sh && nvm use` before Node commands.

Reference project: `~/Learning/ai/workshop`. Port ideas and tested code from it, but do not
copy its structure blindly and never modify it unless asked.

## Status
The codebase is being built task by task. `docs/tasks.md` is the source of truth for what
exists: anything below that belongs to an unchecked task is planned, not yet present.
Check the code before assuming a file or script exists.

## Architecture (target)
- Single Next.js app at the repo root with code under `src/` (alias `@/*` → `src/*`).
  The Cloudflare Worker lives in `worker/` as a separate pnpm workspace package.
- `src/app/(site)` public pages (`(site)/[slug]` serves static pages from `pages`, rich text in `src/lib/rich-text`);
  `(site)/(protected)` requires sign-in; `(admin)/admin` admin area (site content under `admin/content`);
  `src/app/api` holds webhooks (`webhooks/sepay`) and cron endpoints (`cron/*`).
- Auth: the Firebase client SDK signs in, then `src/lib/auth/actions.ts` exchanges the ID token once for an
  httpOnly `session` cookie. Server code resolves the user with `requireUser()` / `requireAdmin()`
  from `src/lib/auth/guards.ts`. The `users/{uid}` document is created server-side when the session is created.
- Data: all writes and almost all reads go through the Admin SDK in `src/lib/db`. The client SDK is
  used only for sign-in and two realtime listeners: order status on the payment page and admin
  notifications (`adminNotifications`, admins only) in the admin area.
- Notifications: `src/lib/notifications` writes jobs to the `notificationJobs` outbox (with `channel`:
  `email` | `message`) inside transactions; a cron processor dispatches them to `EmailProvider`
  (Resend) or `MessageProvider` (Telegram).
- Payments: `src/lib/payments/sepay` verifies the webhook (HMAC + timestamp), dedups, and updates
  orders in a transaction.
- `firebase/` holds Firestore rules (default deny) and indexes; `firebase.json` configures emulators.
- `worker/` calls the web app's `/api/cron/*` with `CRON_SECRET` on a cron trigger.

## Code rules
- `"use server"` only in action files (route-local `_lib/actions.ts`, `src/lib/auth/actions.ts`).
  Every exported action is a public endpoint: check access with `requireUser()` / `requireAdmin()`
  first, and never trust a user ID or ID token from its input.
- Every `src/lib/` file that touches secrets or the Admin SDK starts with `import "server-only"`.
- Server-side Firestore types use the Admin SDK `Timestamp`; never share document types with the client SDK.
- Firestore access lives in repositories under `src/lib/db`; actions, services, and routes call
  repositories instead of `getAdminDb().collection(...)`. Inside transactions, use repository helpers
  that take the transaction object.
- Use constants for status, role, and channel values; no magic strings in queries or comparisons.
- Validate env with the zod schemas in `src/lib/env`; never read `process.env` directly elsewhere.
- Prefer co-location: route-specific code in `_components`, `_lib`, etc. next to the route;
  promote to `src/lib/` or `src/components/` only after real reuse.

## Commands
| Command | Purpose |
|---|---|
| `pnpm dev` | Dev server (port 3000) |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Generate Next route types, then `tsc --noEmit` |
| `pnpm test` | Vitest unit tests (`src/**/__tests__/**/*.test.ts`) |
| `pnpm test:watch` | Vitest in watch mode |
| `pnpm test:emulator` | Integration and Firestore rules tests (`*.emulator.test.ts`); needs `pnpm emulators` running, uses project `demo-firebase-starter-test` |
| `pnpm build` | Production build; prerendering the home page reads `products` from Firestore, so it needs the emulators (or real credentials) |
| `pnpm emulators` | Firebase Auth + Firestore emulators (project `demo-firebase-starter`, UI on port 4000); data persists in `.firebase/emulator-data` |
| `pnpm seed:products` | Create the sample products (`basic`, `pro`) in the emulator (emulator only); skips existing ones |
| `pnpm seed:promo-codes` | Create sample promo codes (one per checkout rule) in the emulator (emulator only); skips existing ones |
| `pnpm storage:check` | Upload, read back and delete a tiny file in the `STORAGE_*` bucket from `.env.local` (use the dev bucket); does not check CORS |
| `pnpm seed:notifications --email <to>` | Queue sample notification jobs in the emulator (emulator only); then call `/api/cron/notifications` with `CRON_SECRET` |
| `pnpm --filter worker test` | Worker unit tests (separate package, not part of `pnpm test`) |
| `pnpm --filter worker typecheck` | Worker typecheck (its own `tsconfig.json`; root checks exclude `worker/`) |
| `pnpm --filter worker dev` | Run the worker locally; trigger the cron with `curl "http://localhost:8787/__scheduled?cron=*+*+*+*+*"` (reads `worker/.dev.vars`) |

## Environment
Copy `.env.example` to `.env.local`: its defaults point the app at the local emulators, so
development needs no real Firebase project. Production uses service account credentials and
must not set any `*_EMULATOR_HOST` variable.

## Reference Docs
Read only the ones relevant to the task:
- `docs/starter-plan.md`: decisions, target structure, versions, known risks.
- `docs/tasks.md`: task list and review workflow.
- `docs/conventions/folder-structure.md`: folder layout, route-private folders, file and test naming.
- `docs/conventions/server-client.md`: `"use server"` vs `server-only`, actions, layering, repositories, transactions.
- `docs/conventions/typescript.md`: type placement, Firestore types and DTOs, constants, zod.
- `docs/plans/*.md`: agreed designs for upcoming tasks (e.g. `products-pricing-media.md` for 8.8–8.11).

## Working Rules

### Task workflow
- Work on **one task** from `docs/tasks.md` at a time; each task is one commit.
- When a task is done, stop and report: what changed, what was verified, what was not.
  Do not start the next task until the user says so.
- If a task turns out too large to review, propose a split before continuing.
- After the user commits a task, mark it `[x]` in `docs/tasks.md`.

### Scope & approach
- Match effort to risk: handle small, local changes directly; for multi-file,
  architectural, or risky changes, present a short plan and wait for approval.
- Solve the requested problem. Mention unrelated issues separately instead of fixing them.
- Read the existing implementation (here, then in the reference project) before adding
  abstractions, refactors, or dependencies.
- Stay within the decided stack and versions in `docs/starter-plan.md`. Suggest alternatives;
  don't switch on your own. If a version must be downgraded, record the reason in the docs.
- Read the docs for the installed version (Next.js 16, firebase-admin 14, etc.) before writing
  code that depends on framework conventions; don't rely on patterns from older versions.

### Questions vs. changes
- When the user asks a question or raises a concern, answer it; don't implement unless asked.
- If ambiguity affects behavior, scope, or architecture, ask before coding.

### Evidence
- State clearly what you verified and what you could not. Never present assumptions as facts.
- Report verification results honestly, including failures.

### Verification
- Run `pnpm lint`, `pnpm typecheck`, and `pnpm test` after changes; for changes in `worker/`, run
  `pnpm --filter worker typecheck` and `pnpm --filter worker test` instead.
- CI (`.github/workflows/ci.yml`) runs on every pull request and push to `main`: lint, typecheck,
  unit tests, worker typecheck and tests, build, and the emulator tests. Keep it passing; when a
  check is added or a command changes, update the workflow too.
- Check behavior and UI on the user's running dev server (`http://localhost:3000`, see
  `.next/dev/lock`) instead of starting another server; use the browser pane for visual checks.
  If it serves stale output (hot reload can miss root layout/metadata changes), ask the user to restart it.
- Run `pnpm build` in place for routing, layout, or config changes: it catches what dev does not
  (Cache Components prerender errors, whole-project type errors, static vs dynamic routes).
  It can run alongside `pnpm dev` (dev writes to `.next/dev`, build to `.next`).
- Add or update tests in `__tests__/` next to the module when changing logic in `src/lib/auth`,
  `src/lib/payments`, `src/lib/notifications`, or `src/lib/db`. Rules and payment-flow changes also need
  emulator tests (`pnpm test:emulator`).

### Confirm first
A request that names the work counts as confirmation for that work, including the installs and
commands that task lists. Ask before anything beyond the request, and always before:
- Deploying (`firebase deploy`, Vercel, `wrangler deploy`) or running scripts against real
  Firebase (`seed`, `make-admin`).
- Sending real emails/messages or calling external APIs with side effects.
- Committing, pushing, or changing branches.
- Deleting files, removing dependencies, or changing Firestore rules/indexes beyond the task.
- Running shell commands outside the task, except read-only ones (`ls`, `git status`, `git diff`)
  and the verification commands above.

### Safety
- Never print values from `.env*` files.
- Never commit service account keys or secrets.

### Communication & git
- Reply in Vietnamese; write code, comments, and commit messages in English.
- Commit messages use `feat:` / `fix:` / `test:` / `docs:` / `chore:` prefixes.
