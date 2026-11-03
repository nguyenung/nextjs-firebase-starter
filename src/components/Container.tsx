import type { ComponentProps } from "react";

/** Centers content and applies the page's horizontal padding. */
export function Container({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`mx-auto w-full max-w-5xl px-4 ${className}`} {...props} />;
}
