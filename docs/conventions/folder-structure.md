# Folder & File Conventions

## Principles

- Prefer co-location: keep code next to the route that uses it.
- Promote code to a shared folder only after real reuse appears, not in anticipation of it.
- Avoid deep nesting and vague names (`utils`, `helpers`, `common`, `misc`); name folders and files
  after the domain (`payments/sepay`, `notifications/email`).

## Top level

```txt
src/
  app/          # routes (App Router)
  components/   # components reused across unrelated routes
  lib/          # cross-route modules: integrations, data access, auth
worker/         # Cloudflare Worker (separate pnpm package)
scripts/        # local dev scripts run with Node directly (`node --env-file=.env.local`)
firebase/       # Firestore rules and indexes
docs/
```

The `@/*` alias points to `src/*`.

## Routes

Route groups split the app by audience; they do not appear in URLs:

```txt
src/app/
  (site)/                # public pages
    (protected)/         # requires sign-in; layout redirects on the server
  (admin)/admin/         # requires the admin role; layout redirects on the server
  api/
    webhooks/<provider>/ # route handlers for incoming webhooks
    cron/<job>/          # endpoints called by the worker
```

Inside a route folder, `_`-prefixed folders are private (they never create URL segments):

| Folder | Contents |
|---|---|
| `_components/` | components used only by this route |
| `_lib/actions.ts` | Server Actions for this route (`"use server"`) |
| `_lib/*.ts` | other route logic: validation, formatting, helpers |
| `_hooks/` | client hooks used only by this route |
| `_types.ts` | types reused within this route |

Create these folders only when the route needs them.

## `src/lib`

One folder per domain or integration:

```txt
src/lib/
  env/             # zod-validated env (server and client)
  firebase/        # admin.ts (server only), client.ts
  auth/            # session cookie, guards, auth actions
  db/              # repositories and server-side document types
  notifications/   # outbox, processor, email/ and message/ providers
  payments/sepay/  # webhook verification, parsing, processing
  format.ts        # small pure helpers used across routes
```

Route-specific logic does not belong here; keep it in the route's `_lib/`.

## Components

- Used by one route: `<route>/_components/`.
- Reused across unrelated routes or the whole app: `src/components/` (flat until there are many).

## Tests

- Unit tests live in `__tests__/` next to the module: `src/lib/payments/sepay/__tests__/verify.test.ts`.
- File name: `<module>.test.ts`.
- Emulator integration and rules tests are named `<module>.emulator.test.ts` and run with
  `pnpm test:emulator` (`vitest.emulator.config.mts`), not with `pnpm test`. Rules tests live in
  `firebase/__tests__/`. They use the project `demo-firebase-starter-test`, separate from the
  development data, and need `pnpm emulators` running.

## File naming

- React components: `PascalCase.tsx` (`OrderTable.tsx`).
- Other modules: `kebab-case.ts` (`order-repository.ts`).
- Next.js special files keep their names (`page.tsx`, `layout.tsx`, `route.ts`, `error.tsx`).
