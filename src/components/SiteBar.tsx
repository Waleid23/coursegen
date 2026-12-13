import Link from "next/link";
import type { ReactNode } from "react";

/** Top bar with the lamp logo; `children` go on the right. */
export function SiteBar({ children }: { children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <Link
        href="/"
        className="flex items-center rounded-lg font-display text-xl font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
      >
        Baam
      </Link>
      {children ?? (
        <p className="rounded-lg border border-line shadow-sm bg-card px-3 py-1 text-xs font-semibold text-muted">
          Free · no sign-up
        </p>
      )}
    </div>
  );
}
