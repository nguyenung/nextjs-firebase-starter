# TypeScript Conventions

## Where types live

- Small, single-use types: inline in the file (`type Props = { title: string }`).
- Reused within one route: `<route>/_types.ts`.
- Owned by one `src/lib` domain: `src/lib/<domain>/types.ts`.
- Firestore document models and their constants: `src/lib/db/types.ts`.

Extract a type only when it is reused; don't create type files in advance.

## Firestore types

- Server-side document types use the Admin SDK `Timestamp` (`firebase-admin/firestore`).
  Never share them with code that uses the client SDK.
- Timestamps are not serializable. Before passing data to a Client Component, map it to a plain
  DTO (dates as ISO strings or epoch milliseconds).
- Each client SDK listener (payment page, admin notification bell) declares its own minimal type for
  the fields it reads.

## Constants and unions

Define value sets once as `as const` objects and derive the union from them:

```ts
export const ORDER_STATUS = {
  PENDING: "pending",
  PAID: "paid",
} as const;

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];
```

## Input and results

- Validate untrusted input (action arguments, webhook bodies, env) with zod and use
  `z.infer<typeof schema>` instead of writing the type twice.
- Expected failures are values, not exceptions: return a discriminated union such as
  `{ success: true; data: T } | { success: false; error: string }`.

## General

- `strict` is on; avoid `any`. Use `unknown` and narrow it.
- Prefer `type` aliases; use `interface` for provider contracts that adapters implement
  (`EmailProvider`, `MessageProvider`).
- Avoid `as` casts except in tests; if production code needs one, explain why in a comment.

## Comments

Write JSDoc for exported functions when they encode business rules, security checks, retries,
idempotency, external side effects, or non-obvious constraints. Don't write doc blocks that only
repeat the signature.
