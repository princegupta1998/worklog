"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";

/**
 * A GET form that updates the URL when any field changes (selects/dates
 * immediately, text inputs on Enter). Filters live in the URL so pages are
 * shareable, bookmarkable, and the same params drive the Excel export.
 */
export function FilterForm({ children, className }: { children: React.ReactNode; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const ref = React.useRef<HTMLFormElement>(null);
  const [pending, startTransition] = React.useTransition();

  function apply() {
    const form = ref.current;
    if (!form) return;
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(form).entries()) {
      if (typeof v === "string" && v.trim()) params.set(k, v.trim());
    }
    const qs = params.toString();
    startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname));
  }

  return (
    <form
      ref={ref}
      className={className}
      data-pending={pending || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
      onChange={(e) => {
        const t = e.target as HTMLElement;
        if (t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && t.type === "date")) apply();
      }}
    >
      {children}
    </form>
  );
}
