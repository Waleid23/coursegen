/**
 * "Learn from my notes": splitting notes into citable chunks, picking the
 * chunks relevant to a lesson, and validating [N#] citations.
 * Shared by client (display) and server (prompts) so chunk ids always match.
 */

export const NOTES_MAX = 15_000;
export const CHUNK_MIN = 500;
export const CHUNK_MAX = 800;
/** Max characters of notes sent with each lesson (free-tier token budget). */
export const LESSON_NOTES_BUDGET = 4_500;

export type NoteChunk = { id: string; text: string };

/** Splits text longer than `max` at the best boundary available. */
function splitLong(text: string, max: number): string[] {
  for (const separator of [/\n+/, /(?<=[.!?])\s+/]) {
    const parts = text.split(separator).filter((p) => p.trim());
    if (parts.length > 1) {
      return groupPieces(parts, 0, max, "\n").flatMap((p) =>
        p.length > max ? splitLong(p, max) : [p],
      );
    }
  }
  // No line or sentence breaks: hard-split at the last space before `max`.
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const cut = rest.lastIndexOf(" ", max);
    const at = cut > max / 2 ? cut : max;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** Joins pieces into groups that reach `min` without going over `max`. */
function groupPieces(
  pieces: string[],
  min: number,
  max: number,
  joiner: string,
): string[] {
  const groups: string[] = [];
  let current = "";
  for (const piece of pieces) {
    if (!current) {
      current = piece;
    } else if (
      current.length >= min ||
      current.length + joiner.length + piece.length > max
    ) {
      groups.push(current);
      current = piece;
    } else {
      current += joiner + piece;
    }
  }
  if (current) groups.push(current);
  return groups;
}

/** Splits notes into ~500–800 character chunks on paragraph boundaries. */
export function chunkNotes(raw: string): NoteChunk[] {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  if (!text) return [];
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => (p.length > CHUNK_MAX ? splitLong(p, CHUNK_MAX) : [p]));
  return groupPieces(paragraphs, CHUNK_MIN, CHUNK_MAX, "\n\n").map(
    (chunkText, i) => ({ id: `N${i + 1}`, text: chunkText }),
  );
}

const STOPWORDS = new Set(
  "the and for are but not you all any can had her was one our out has have him his how its may new now see two who did get let put say she too use with that this from they will what when your into than then them were been more some such only also each which their there about would these other could after first most over very just like what why".split(
    " ",
  ),
);

function terms(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9áéíóúñü]{3,}/g) ?? []).filter(
    (w) => !STOPWORDS.has(w),
  );
}

/**
 * Picks the chunks most relevant to `query` (keyword overlap weighted by
 * rarity), up to `budget` characters, returned in their original order.
 * If all notes fit in the budget, returns them all.
 */
export function selectRelevantChunks(
  chunks: NoteChunk[],
  query: string,
  budget = LESSON_NOTES_BUDGET,
): NoteChunk[] {
  const total = chunks.reduce((n, c) => n + c.text.length, 0);
  if (total <= budget) return chunks;

  const chunkTerms = chunks.map((c) => new Set(terms(c.text)));
  const queryTerms = [...new Set(terms(query))];
  const idf = (term: string) => {
    const df = chunkTerms.filter((set) => set.has(term)).length;
    return df ? Math.log(1 + chunks.length / df) : 0;
  };
  const weights = new Map(queryTerms.map((t) => [t, idf(t)]));

  const ranked = chunks
    .map((chunk, i) => ({
      i,
      chunk,
      score: queryTerms.reduce(
        (s, t) => s + (chunkTerms[i].has(t) ? (weights.get(t) ?? 0) : 0),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score || a.i - b.i);

  const picked: typeof ranked = [];
  let used = 0;
  for (const item of ranked) {
    if (picked.length > 0 && used + item.chunk.text.length > budget) continue;
    picked.push(item);
    used += item.chunk.text.length;
  }
  return picked.sort((a, b) => a.i - b.i).map((p) => p.chunk);
}

/** Matches [N3] and grouped forms like [N1, N4]. */
const CITATION_RE = /\[\s*(N\d+(?:\s*[,;]\s*N\d+)*)\s*\]/g;

export type CitationCheck = {
  /** Text with invalid ids removed and groups split into [N1][N4]. */
  text: string;
  /** Distinct valid chunk ids cited, in order of first use. */
  used: string[];
  validCount: number;
  badCount: number;
};

/** Removes citations to chunk ids that don't exist and counts them. */
export function validateCitations(
  markdown: string,
  validIds: ReadonlySet<string>,
): CitationCheck {
  const used: string[] = [];
  let validCount = 0;
  let badCount = 0;
  const text = markdown.replace(CITATION_RE, (_match, group: string) => {
    const ids = group.split(/\s*[,;]\s*/);
    const kept = ids.filter((id) => validIds.has(id));
    validCount += kept.length;
    badCount += ids.length - kept.length;
    for (const id of kept) if (!used.includes(id)) used.push(id);
    return kept.map((id) => `[${id}]`).join("");
  });
  return { text, used, validCount, badCount };
}

/** Removes every citation (for short fields like titles). */
export function stripCitations(text: string): string {
  return text
    .replace(CITATION_RE, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
