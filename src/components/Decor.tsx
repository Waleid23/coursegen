/** Decorative gold sparkles for the sides of the home hero (aria-hidden). */

function Sparkle({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        d="M12 0c1 8 4 11 12 12-8 1-11 4-12 12-1-8-4-11-12-12 8-1 11-4 12-12z"
      />
    </svg>
  );
}

/** Sides of the home hero: sparkles on both sides. */
export function HeroDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 hidden xl:block"
    >
      <Sparkle className="absolute top-0 -right-28 size-5 animate-pulse text-gold opacity-70" />
      <Sparkle className="absolute top-24 -right-12 size-3 text-gold opacity-50" />
      <Sparkle className="absolute top-6 -left-40 size-7 animate-pulse text-gold opacity-60" />
      <Sparkle className="absolute top-40 -left-24 size-4 text-gold opacity-50" />
      <Sparkle className="absolute top-72 -left-52 size-3 text-gold opacity-40" />
      <Sparkle className="absolute top-80 -right-40 size-4 animate-pulse text-gold opacity-50" />
    </div>
  );
}
