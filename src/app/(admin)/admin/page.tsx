import { requireAdmin } from "@/lib/auth/guards";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function AdminDashboardPage() {
  await requireAdmin();

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
    </section>
  );
}
