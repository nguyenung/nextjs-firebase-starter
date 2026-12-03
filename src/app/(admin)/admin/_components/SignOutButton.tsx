"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useAuth } from "@/components/AuthProvider";

/** Signs out and leaves the admin area for the home page. */
export function SignOutButton() {
  const { signOut } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        // signOut reports its own failure; the home page shows it in the header
        await signOut();
        router.replace("/");
      }}
      className="inline-flex items-center gap-1 text-sm text-foreground/70 hover:text-foreground disabled:opacity-50"
    >
      <LogOut className="size-3.5" aria-hidden />
      {pending ? "Đang đăng xuất..." : "Đăng xuất"}
    </button>
  );
}
