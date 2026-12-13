import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { CitationChip } from "@/components/CitationChip";
import { type NoteChunk, validateCitations } from "@/lib/notes";
import { stripUrls } from "@/lib/safety";

const CITE_PREFIX = "#cite-";
const GENERAL_HREF = "#general-knowledge";

/**
 * Turns [N3] into links our `a` renderer shows as chips, after removing
 * citations to chunks that don't exist. Also highlights "(General knowledge)".
 */
function prepare(markdown: string, chunks: NoteChunk[]): string {
  // Never show URLs the AI wrote (models invent sources).
  let text = stripUrls(markdown).text;
  if (chunks.length) {
    const ids = new Set(chunks.map((c) => c.id));
    text = validateCitations(text, ids).text.replace(
      /\[(N\d+)\](?!\()/g,
      (_m, id: string) => `[${id}](${CITE_PREFIX}${id})`,
    );
  }
  return text.replace(
    /\(General knowledge\)/gi,
    `[General knowledge](${GENERAL_HREF})`,
  );
}

type Props = { markdown: string; chunks: NoteChunk[] };

export function LessonMarkdown({ markdown, chunks }: Props) {
  const byId = new Map(chunks.map((c) => [c.id, c]));

  const components: Components = {
    a({ href, children }) {
      if (href?.startsWith(CITE_PREFIX)) {
        const chunk = byId.get(href.slice(CITE_PREFIX.length));
        return chunk ? <CitationChip chunk={chunk} /> : null;
      }
      if (href === GENERAL_HREF) {
        return (
          <span
            title="Not from your notes — the AI added this. Double-check it."
            className="mx-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900 dark:text-amber-100"
          >
            General knowledge
          </span>
        );
      }
      // Lessons shouldn't contain links (the AI is told not to add URLs);
      // render any that slip through as plain text, never as a clickable link.
      return <span>{children}</span>;
    },
    // Never load images from AI-written URLs.
    img: () => null,
  };

  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {prepare(markdown, chunks)}
    </ReactMarkdown>
  );
}
