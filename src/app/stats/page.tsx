import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { getStats } from "@/lib/metrics";
import { buildStatTiles } from "@/lib/statsView";

export const metadata: Metadata = {
  title: "Stats · CourseCraft",
  robots: { index: false },
};

export default function StatsPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-12">
      <header className="flex flex-col gap-2">
        <Link
          href="/"
          className="w-fit text-sm text-muted hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:outline-none"
        >
          ← CourseCraft
        </Link>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">
          How CourseCraft is doing
        </h1>
        <p className="text-muted">
          Running totals since stats were turned on. No topics or personal
          details are stored here.
        </p>
      </header>
      <Suspense
        fallback={
          <p role="status" className="text-muted">
            Loading stats…
          </p>
        }
      >
        <Stats />
      </Suspense>
    </main>
  );
}

async function Stats() {
  await io(); // live totals: read on every request, never prerendered
  let stats: Awaited<ReturnType<typeof getStats>>;
  try {
    stats = await getStats();
  } catch {
    return (
      <p className="rounded-lg border border-line p-4">
        Stats couldn&apos;t be loaded right now. Try again in a minute.
      </p>
    );
  }
  if (!stats) {
    return (
      <p className="rounded-lg border border-line p-4">
        Stats are off. They need the optional free Upstash Redis database
        (UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN).
      </p>
    );
  }

  const { hero, tiles } = buildStatTiles(stats);
  return (
    <section aria-label="Stats" className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 rounded-3xl border border-line bg-card p-6">
        <p className="text-sm text-muted">{hero.label}</p>
        <p className="font-display text-6xl font-extrabold text-ink">
          {hero.value}
        </p>
        <p className="text-sm text-muted">{hero.detail}</p>
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((tile) => (
          <li
            key={tile.label}
            className="flex flex-col gap-1 rounded-2xl border border-line bg-card p-4"
          >
            <p className="text-sm text-muted">{tile.label}</p>
            <p className="text-2xl font-semibold text-ink">{tile.value}</p>
            <p className="text-xs text-muted">{tile.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
