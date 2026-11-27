"use client";

import { ArrowRight } from "lucide-react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/Button";

/** Disabled while the order is being created, so a double click does not create two orders. */
export function CheckoutButton() {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending} className="w-full">
      {pending ? "Đang tạo đơn..." : "Thanh toán"}
      <ArrowRight className="size-4" aria-hidden />
    </Button>
  );
}
