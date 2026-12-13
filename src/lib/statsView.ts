import type { StatField } from "@/lib/metrics";

export type StatTile = {
  label: string;
  value: string;
  /** What the number is out of, e.g. "3 of 40 lessons". */
  detail: string;
};

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function formatCount(n: number): string {
  return n < 10_000 ? n.toLocaleString("en-US") : compact.format(n);
}

function percent(part: number, whole: number): string {
  if (whole <= 0) return "—";
  return `${Math.round((part / whole) * 100)}%`;
}

function seconds(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** Turns the raw totals into the numbers shown on /stats. */
export function buildStatTiles(stats: Partial<Record<StatField, number>>): {
  hero: StatTile;
  tiles: StatTile[];
} {
  const n = (field: StatField) => stats[field] ?? 0;

  const verified =
    n("quiz_agreed_first_try") + n("quiz_fixed") + n("quiz_flagged");

  return {
    hero: {
      label: "Courses generated",
      value: formatCount(n("courses_generated")),
      detail: `${formatCount(n("courses_from_cache"))} served from cache`,
    },
    tiles: [
      {
        label: "Average time to first token",
        value:
          n("first_token_count") > 0
            ? seconds(n("first_token_ms_total") / n("first_token_count"))
            : "—",
        detail: `across ${formatCount(n("first_token_count"))} lessons`,
      },
      {
        label: "Lessons failing validation",
        value: percent(n("lessons_failed_validation"), n("lessons_validated")),
        detail: `${formatCount(n("lessons_failed_validation"))} of ${formatCount(n("lessons_validated"))} lessons`,
      },
      {
        label: "Retry success rate",
        value: percent(n("calls_recovered"), n("calls_retried")),
        detail: `${formatCount(n("calls_recovered"))} of ${formatCount(n("calls_retried"))} retried requests recovered`,
      },
      {
        label: "Fallback model used",
        value: formatCount(n("fallback_used")),
        detail: "requests answered by the backup model",
      },
      {
        label: "Quiz answer keys confirmed",
        value: percent(n("quiz_agreed_first_try"), verified),
        detail: `${formatCount(n("quiz_agreed_first_try"))} of ${formatCount(verified)} checked questions agreed first try`,
      },
      {
        label: "Harmful topics rejected",
        value: formatCount(n("topics_rejected")),
        detail: `out of ${formatCount(n("topics_checked"))} topics checked`,
      },
      {
        label: "Problem reports",
        value: formatCount(n("reports")),
        detail: "sent from lesson cards",
      },
      {
        label: "Links removed from AI output",
        value: formatCount(n("urls_removed")),
        detail: `${formatCount(n("citations_bad"))} invalid citations also removed`,
      },
    ],
  };
}
