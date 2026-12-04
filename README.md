# Next.js + Firebase Starter

A small, working base for sites that sell a few fixed-price products by bank transfer: a landing page,
sign-in, SePay payment, a minimal user dashboard, and a minimal admin area. Fork it, apply your own
design, and remove what you do not need.

The UI is deliberately plain. The starter ships the flows, the data model, and the operational pieces
(webhooks, notifications, cron, tests, CI); the look is left to each site.

**Good fit:** course or workshop sales, event registration and tickets, digital products (ebooks,
templates), service packages (consulting, coaching), paid one-time membership, fixed-amount
fundraising, or a small business site that only needs the content pages.

**Not a good fit without significant work:** carts with many items, inventory and shipping;
recurring card subscriptions; marketplaces; multi-tenant apps; content-heavy blogs; multilingual
sites. See [When to outgrow the starter](#when-to-outgrow-the-starter).

## Features

- **Public site:** home page with product cards and an image banner (carousel), static pages edited
  in a rich text editor, header and footer menus, a dismissible announcement bar with a schedule.
- **Users:** Google sign-in, checkout with promo codes, a payment page with the SePay QR code that
  updates live when the transfer arrives, an account page with order history.
- **Admin:** stats, orders, bank transactions, users, products (prices, images, sort order), promo
  codes, a media library (S3-compatible storage), site content (pages, menus, announcement, banner),
  notification settings, live notifications when a payment arrives.
- **Operations:** SePay webhook with HMAC and timestamp checks and dedup; a notification outbox that
  sends email (Resend) and messages (Telegram) with retries and a dry-run mode; a Cloudflare Worker
  cron; Firestore rules that deny by default; unit, rules and integration tests; GitHub Actions CI.

## Stack

Next.js 16 (App Router, Cache Components), React, TypeScript, Tailwind CSS 4, Firebase Auth and
Firestore (Admin SDK on the server), Resend, Telegram, Cloudflare R2 or any S3-compatible storage,
Cloudflare Workers for cron, Vercel for hosting, Vitest. Node 26 and pnpm.

## Getting started

Local development runs entirely on the Firebase emulators: no Firebase project or secrets needed.

**Requirements:** Node 26 (see `.nvmrc`; `nvm use`), pnpm (version pinned in `package.json`,
`corepack enable` picks it up), and Java 21 or later for the Firebase emulators.

```bash
pnpm install
cp .env.example .env.local
```

Start the emulators in one terminal and leave them running (Emulator UI on
http://localhost:4000; data persists in `.firebase/emulator-data`):

```bash
pnpm emulators
```

In a second terminal, add sample data and start the app on http://localhost:3000:

```bash
pnpm seed:products
pnpm seed:promo-codes
pnpm dev
```

**Become an admin:** sign in once with Google on the site (the emulator shows a fake account picker),
then open the Emulator UI → Firestore → `users/{your uid}` and change `role` from `user` to `admin`.
Reload, and the account menu links to `/admin`. There is no script for this yet.

**Optional services in development:**

- **Image uploads** (products, pages, banner) need a storage bucket. Follow the steps in
  `.env.example` (a separate dev bucket), then run `pnpm storage:check`.
- **Email and Telegram** stay in dry-run mode (jobs are logged, not sent) until
  `EMAIL_DELIVERY_ENABLED` / `TELEGRAM_DELIVERY_ENABLED` are `true`. To try the processor, queue
  sample jobs with `pnpm seed:notifications --email you@example.com` and call
  `/api/cron/notifications` with `Authorization: Bearer <CRON_SECRET>`.
- **Payments:** without the `SEPAY_*` variables the payment page shows no bank details and the
  webhook rejects every request. To test payments without a real transfer, set
  `SEPAY_WEBHOOK_SECRET` to any value, create an order on the site, then send the webhook SePay would
  send: `pnpm sepay:webhook --order <order code> --amount <vnd>`. The script only sends to
  `localhost`; the header of `scripts/sepay-webhook.mts` lists more cases (underpaid, unmatched,
  duplicate, expired or wrong signature).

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
| `pnpm start` | Serve the production build |
| `pnpm emulators` | Firebase Auth + Firestore emulators (project `demo-firebase-starter`, UI on port 4000); data persists in `.firebase/emulator-data` |
| `pnpm seed:products` | Create the sample products (`basic`, `pro`) in the emulator (emulator only); skips existing ones |
| `pnpm seed:promo-codes` | Create sample promo codes (one per checkout rule) in the emulator (emulator only); skips existing ones |
| `pnpm sepay:webhook --order <code> --amount <vnd>` | Send a signed SePay webhook to the local dev server (localhost only), as after a bank transfer; reads `SEPAY_WEBHOOK_SECRET` from `.env.local` |
| `pnpm seed:notifications --email <to>` | Queue sample notification jobs in the emulator (emulator only); then call `/api/cron/notifications` with `CRON_SECRET` |
| `pnpm storage:check` | Upload, read back and delete a tiny file in the `STORAGE_*` bucket from `.env.local` (use the dev bucket); does not check CORS |
| `pnpm --filter worker test` | Worker unit tests (separate package, not part of `pnpm test`) |
| `pnpm --filter worker typecheck` | Worker typecheck (its own `tsconfig.json`; root checks exclude `worker/`) |
| `pnpm --filter worker dev` | Run the worker locally; trigger the cron with `curl "http://localhost:8787/__scheduled?cron=*+*+*+*+*"` (reads `worker/.dev.vars`) |

## Project structure

```
src/
  app/
    (site)/                 public pages; [slug] serves static pages
      (protected)/          sign-in required: checkout, payment, account
    (admin)/admin/          admin area
    api/
      webhooks/sepay/       SePay payment webhook
      cron/                 endpoints the worker calls
  components/               shared UI
  lib/
    auth/                   session cookie, requireUser() / requireAdmin()
    db/                     Firestore repositories and server-side types
    env/                    zod schemas for environment variables
    notifications/          outbox, processor, email and message providers
    payments/sepay/         webhook verification and order updates
    storage/, media/        S3-compatible uploads and the media library
worker/                     Cloudflare Worker (cron), its own pnpm package
firebase/                   Firestore rules and indexes, rules tests
scripts/                    seed and check scripts (emulator / dev only)
docs/                       plan, task list, conventions, designs
```

Route-specific code lives next to the route in `_components` and `_lib`. Conventions:
[folder structure](docs/conventions/folder-structure.md),
[server and client code](docs/conventions/server-client.md),
[TypeScript](docs/conventions/typescript.md).

## Environment variables

`.env.example` lists every variable with setup notes; its defaults point at the emulators. The app
validates them at startup with the zod schemas in `src/lib/env`. Never commit real values.

| Variables | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_*` | Yes | Firebase web app config (public) |
| `FIREBASE_PROJECT_ID` | Yes | Admin SDK project |
| `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Production | Service account (secret) |
| `*_EMULATOR_HOST`, `METADATA_SERVER_DETECTION` | Development only | Point the SDKs at the emulators; never set in production |
| `CRON_SECRET` | For cron | Bearer token for `/api/cron/*`; at least 32 characters |
| `SEPAY_WEBHOOK_SECRET` | For payments | HMAC secret of the SePay webhook |
| `SEPAY_BANK_CODE`, `SEPAY_BANK_ACCOUNT_NUMBER`, `SEPAY_BANK_ACCOUNT_NAME` | For payments | Receiving account shown on the payment page and in the QR |
| `EMAIL_DELIVERY_ENABLED`, `RESEND_API_KEY`, `EMAIL_FROM` | For email | Off = dry run |
| `TELEGRAM_DELIVERY_ENABLED`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | For messages | Off = dry run |
| `STORAGE_*` | For image uploads | S3-compatible bucket; set all or none (`STORAGE_REGION` is optional, default `auto`) |

## Deployment

The default setup: the web app on Vercel, Firestore in `asia-southeast1`, the cron worker on
Cloudflare. Keep separate Firebase projects and storage buckets for staging and production.

### 1. Firebase

1. Create a Firebase project and a Firestore database (Native mode; `asia-southeast1` for Vietnam).
2. Authentication → Sign-in method: enable **Google**. Under Settings → Authorized domains, add the
   production domain.
3. Project settings → Your apps: add a web app; its config fills the `NEXT_PUBLIC_FIREBASE_*`
   variables.
4. Project settings → Service accounts → Generate new private key; it fills `FIREBASE_CLIENT_EMAIL`
   and `FIREBASE_PRIVATE_KEY`. Store the key only in the host's secret settings.
5. Deploy the rules and indexes (run this again whenever `firebase/` changes):

   ```bash
   pnpm exec firebase deploy --only firestore --project <your-project-id>
   ```

### 2. Services

- **Storage:** a production bucket and API token as in `.env.example`; add the production origin to
  the bucket's CORS `AllowedOrigins`. Image URLs must start with `STORAGE_PUBLIC_BASE_URL`
  (`next.config.ts` allows only that origin), so set it before building.
- **Resend:** verify the sending domain, then set `RESEND_API_KEY`, `EMAIL_FROM`, and
  `EMAIL_DELIVERY_ENABLED=true`.
- **Telegram:** create a bot with @BotFather, add it to the admin chat, then set
  `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `TELEGRAM_DELIVERY_ENABLED=true`.
- **SePay:** add a webhook to `https://<your-domain>/api/webhooks/sepay` with HMAC-SHA256 auth and a
  JSON body; copy its secret into `SEPAY_WEBHOOK_SECRET` and set the `SEPAY_BANK_*` variables.

### 3. Vercel

1. Import the repository; Vercel detects Next.js and pnpm. Node comes from `engines.node`.
2. Set the function region to `sin1` (Settings → Functions), close to Firestore.
3. Add the environment variables above for Production (and Preview, with staging values). Do not
   set any `*_EMULATOR_HOST` variable.
4. Deploy. The build prerenders the home page from Firestore, so it needs the Firebase credentials
   at build time, not only at runtime.

### 4. Cron worker

The worker calls `/api/cron/*` every minute (notification delivery and retries).

```bash
cd worker
pnpm exec wrangler secret put CRON_SECRET   # same value as the web app's
```

Set `APP_URL` in `worker/wrangler.jsonc` to the web app's origin (no trailing slash), then run
`pnpm exec wrangler deploy` from `worker/`. The worker has no public URL.

### 5. First admin

Sign in on the production site, then in the Firebase console → Firestore → `users/{uid}` set `role` to
`admin`. Later admins can be promoted the same way; access is re-checked on every admin request, so
changing the role back revokes it at once.

### Hosting elsewhere

Nothing in the code depends on Vercel APIs: Firebase, storage, email, Telegram, and SePay are external
services, and cron is a plain HTTPS call. Any Node host (a VPS, Docker, Railway, Render, Fly) can run
`pnpm build && pnpm start`. Things to plan for, not yet tested here:

- **More than one instance:** `"use cache"` entries and `updateTag()` are in-process by default, so an
  admin edit refreshes only the instance that served it. Run one instance or configure a shared cache
  handler (for example Redis).
- **Build-time data:** the build needs Firestore credentials (or the emulator, as in CI).
- **HTTPS and proxies:** the SePay webhook needs public HTTPS; the reverse proxy must forward the
  `X-Forwarded-*` headers.
- **Cron:** keep the Cloudflare Worker, or replace it with a system cron job that calls the same
  endpoint with the bearer token.
- **Edge runtimes** (for example Cloudflare Workers through OpenNext) are riskier: `firebase-admin`
  needs full Node APIs.

## Starting a new site from the starter

1. Fork or copy the repository and rename the package, the worker (`worker/wrangler.jsonc`), and the
   emulator project IDs if you like.
2. Create the Firebase project and services for the new site (see [Deployment](#deployment)).
3. Apply a design (see below).
4. Create the products, pages (including terms and privacy), menus, and banner in the admin area.
5. Remove the features the site does not need, with their tests, rules, and indexes.

### Design is your job

The starter's public pages are intentionally plain: they show that the flows work, not what the site
should look like. A site built on it is not ready to launch until it has its own design, so plan for
that work from the start: a theme, a template, or a custom design, whichever fits the project. The
admin area is functional as it is and usually needs no redesign.

## When to outgrow the starter

Consider a different architecture, not more patches, when the site needs:

- reports, search, or filtering across many fields (Firestore has no joins or group by: look at SQL
  or a search service);
- several payment gateways, cards, subscriptions, refunds, or invoices (the payment flow is built
  for SePay bank transfers);
- carts, inventory, or shipping (each order holds one product);
- roles beyond `user` and `admin`, teams, or tenants;
- many authors, editorial workflows, or translations (a headless CMS fits better);
- several instances or heavy background work (a shared cache and a real queue).

## Testing and CI

- `pnpm test`: unit tests next to the code in `__tests__/`.
- `pnpm test:emulator`: Firestore rules, repositories, and the payment flow on the emulators
  (`pnpm emulators` must be running).
- `.github/workflows/ci.yml` runs lint, typecheck, unit tests, the worker checks, the build, and the
  emulator tests on every pull request and push to `main`. It needs no secrets.

## Documentation

- [docs/conventions/](docs/conventions/): folder layout, server and client code, TypeScript.
- [docs/plans/](docs/plans/) (in Vietnamese): designs for products, pricing and media, and site content.
- [CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md): rules for AI coding agents working in this repo.

## License

[MIT](LICENSE)
