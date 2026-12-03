import { redirect } from "next/navigation";

/** The content area opens on its first tab. */
export default function ContentPage() {
  redirect("/admin/content/pages");
}
