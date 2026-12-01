import { requireAdmin } from "@/lib/auth/guards";
import { getSiteSettings } from "@/lib/db/settings-repository";
import { getServerEnv } from "@/lib/env/server";
import { getDryRunChannels } from "@/lib/notifications/processor";

import { SettingsForm } from "./_components/SettingsForm";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function AdminSettingsPage() {
  await requireAdmin();
  const settings = await getSiteSettings();

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">Cài đặt</h1>
      <SettingsForm {...settings} dryRun={getDryRunChannels(getServerEnv())} />
    </section>
  );
}
