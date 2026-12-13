/**
 * Accuracy guards for AI-written text. Models invent plausible-looking
 * sources, so the app never shows a URL the AI wrote: links are reduced to
 * their text and bare URLs/domains are removed. The only links users see are
 * the search links the app builds itself (see checkLinks).
 */

const MD_IMAGE = /!\[([^\]]*)\]\([^)]*\)/g;
const MD_LINK = /\[([^\]]+)\]\(\s*(?:https?:|www\.|mailto:)[^)]*\)/gi;
const BARE_URL = /\b(?:https?:\/\/|www\.)[^\s<>()\]]+/gi;
// Bare domains like "Python.org" or "khanacademy.org/biology" (common TLDs
// only, so normal words like "e.g." or "Node.js" are untouched). These are
// usually site names, so we keep the name and drop the domain part.
const BARE_DOMAIN =
  /\b([a-z0-9-]+)(?:\.[a-z0-9-]+)*\.(?:com|org|net|edu|gov|io|co|uk|info)\b(?:\/[^\s<>()]*)?/gi;

export const URL_REMOVED = "";

/** Removes AI-written URLs, keeping link text. Returns how many were removed. */
export function stripUrls(text: string): { text: string; removed: number } {
  let removed = 0;
  const count =
    (replacement: string | ((...args: string[]) => string)) =>
    (...args: string[]) => {
      removed++;
      return typeof replacement === "string"
        ? replacement
        : replacement(...args);
    };
  const out = text
    .replace(
      MD_IMAGE,
      count((_m: string, alt: string) => alt),
    )
    .replace(
      MD_LINK,
      count((_m: string, label: string) => label),
    )
    .replace(BARE_URL, count(URL_REMOVED))
    .replace(
      BARE_DOMAIN,
      count((_m: string, name: string) => name),
    )
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]{2,}/g, " ");
  return { text: out, removed };
}

/** Search links the app builds itself — never from AI output. */
export function checkLinks(
  lessonTitle: string,
  topic: string,
): { label: string; href: string }[] {
  const query = `${lessonTitle} ${topic}`.trim();
  return [
    {
      label: "Wikipedia",
      href: `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(lessonTitle)}`,
    },
    {
      label: "Google",
      href: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
    },
  ];
}
