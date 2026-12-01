import { Suspense } from "react";

import { requireAdmin } from "@/lib/auth/guards";

import { AdminNav } from "./_components/AdminNav";

// First gate only: pages still call requireAdmin() themselves, since layouts do not re-render
// on client navigation. The session read sits behind Suspense as Cache Components requires.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense>
        <RequireAdmin>{children}</RequireAdmin>
      </Suspense>
    </main>
  );
}

async function RequireAdmin({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  // Inside the check, so visitors who are not admins never see the admin links
  return (
    <>
      <AdminNav notificationsReadAt={admin.notificationsReadAt} />
      {children}
    </>
  );
}
