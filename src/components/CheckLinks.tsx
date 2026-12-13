import { checkLinks } from "@/lib/safety";

/** "Check this topic" search links. Built by the app, never by the AI. */
export function CheckLinks({ title, topic }: { title: string; topic: string }) {
  return (
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      <span className="font-medium">Check this topic:</span>{" "}
      {checkLinks(title, topic).map((link, i) => (
        <span key={link.label}>
          {i > 0 && " · "}
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:text-blue-400"
          >
            {link.label}
            <span className="sr-only"> search (opens in a new tab)</span>
          </a>
        </span>
      ))}
    </p>
  );
}
