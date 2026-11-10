import { Suspense } from "react";

import { requireUser } from "@/lib/auth/guards";

// First gate only: pages still call requireUser() themselves, since layouts do not re-render
// on client navigation. The session read sits behind Suspense as Cache Components requires.
export default function ProtectedLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense>
      <RequireUser>{children}</RequireUser>
    </Suspense>
  );
}

async function RequireUser({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
