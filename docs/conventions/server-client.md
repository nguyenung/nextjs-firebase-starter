# Server/Client Boundaries & Data Access

## Where code runs

- Pages and layouts are Server Components by default. Add `"use client"` only to components that
  need state, effects, or browser APIs, and keep them as small leaves.
- The browser talks to the server only through Server Actions and route handlers.
- The Firebase client SDK is used for three things only: Google sign-in, the realtime order-status
  listener on the payment page, and the realtime admin-notification listener (bell) in the admin area.
  Everything else goes through the server with the Admin SDK. Each listener has a rule that opens only
  what it reads, with rules tests.
- SDK entry points: `src/lib/firebase/admin.ts` (`server-only`: `getAdminApp/Db/Auth()`) and
  `src/lib/firebase/client.ts` (`client-only`: `getClientApp/Auth/Db()`). Both initialize on first use.

## `"use server"` vs `server-only`

| | `"use server"` | `import "server-only"` |
|---|---|---|
| Meaning | every export becomes a public endpoint the browser can call | build fails if a Client Component imports the file |
| Use in | action files only: `<route>/_lib/actions.ts`, `src/lib/auth/actions.ts` | every `src/lib` module that touches secrets or the Admin SDK |

Never put `"use server"` on a library module: it would expose all its exports as endpoints.

## Server Actions

Every exported action:

1. Checks access first with `requireUser()` or `requireAdmin()` from `src/lib/auth/guards.ts`.
2. Takes the user ID from the session, never from its input. It never accepts an ID token.
3. Validates its input with zod before using it.
4. Returns a serializable result (`{ success: true, ... } | { success: false, error }`) instead of
   throwing for expected failures.

## Protected pages

- The `(protected)` and `(admin)` layouts redirect on the server as a first gate, but layouts do not
  re-render on client navigation. Every protected page also calls `requireUser()` / `requireAdmin()`.
- Guarded pages export `instant = false`: the guard redirects signed-out visitors, so Cache
  Components cannot validate instant navigation for them.

## Layering

```txt
Page / Client Component
→ Server Action (<route>/_lib/actions.ts)
→ domain module (src/lib/<domain>, when shared or tied to an external provider)
→ repository (src/lib/db)
→ Firestore
```

Webhooks and cron follow the same flow from `src/app/api`:

```txt
src/app/api/webhooks/sepay/route.ts
→ src/lib/payments/sepay (verify signature, parse, process)
→ src/lib/db repositories
```

Logic used by a single route stays in that route's `_lib/`. Move it to `src/lib/<domain>` once a
second entry point needs it or it wraps an external provider.

## Repositories (`src/lib/db`)

- Repositories own collection names, document paths, queries, and reads/writes. Nothing else
  calls `getAdminDb().collection(...)`.
- They use the Admin SDK only and start with `import "server-only"`. There are no client-SDK
  repositories.
- Keep them thin: no business rules, workflows, or route-specific behavior.
- Name methods after the data operation: `getOrderByCode()`, `createOrder()`, `updateOrder()`.
  Feature names (`createCheckoutOrder()`) belong in actions or domain modules.
- One file per collection: `src/lib/db/<collection>-repository.ts`, with the collection name as a
  module constant. Document types and their constants live in `src/lib/db/types.ts`.
- Reads cast `snapshot.data()` to the document type once, inside the repository, with a comment:
  only the server writes these collections, so the stored shape is trusted.
- Writes set `createdAt` / `updatedAt` with `FieldValue.serverTimestamp()`. Creates use
  `create()` (never overwrite) and report an existing document via `isAlreadyExistsError()`.
- Add a method when a task needs it; there is no generic base repository.

### Transactions

`getAdminDb().runTransaction()` may be called from an action or domain module because it coordinates
several repositories. Inside it, use repository helpers that take the transaction object
(`getOrderByCodeInTransaction(tx, code)`) instead of building document references inline.

Side effects (emails, messages) are never sent inside a transaction: write a job to the
`notificationJobs` outbox in the same transaction and let the cron processor send it.

## Constants

Status, role, and channel values come from constants next to their document types in `src/lib/db`;
never compare or query with string literals.

```ts
.where("status", "==", ORDER_STATUS.PAID) // not "paid"
```

## Environment variables

Read env only through the zod schemas in `src/lib/env` (server and client separately). Only
`NEXT_PUBLIC_*` values may reach the client; the server schema module imports `server-only`.
