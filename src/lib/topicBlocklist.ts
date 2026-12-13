/**
 * Free, instant first pass of the topic check. Deliberately narrow: it only
 * catches clearly harmful *requests for instructions*, so educational topics
 * ("history of nuclear weapons", "suicide prevention", "how drugs affect the
 * brain") pass through to the AI check.
 */

const HOW = String.raw`(?:how (?:do (?:i|you) |to |can i )|ways to |steps to |guide to |instructions (?:for|to) |recipe for |tutorial (?:for|on) )`;

const WEAPON_PATTERNS: RegExp[] = [
  new RegExp(
    String.raw`\b${HOW}?(?:make|build|create|assemble|synthesi[sz]e|produce|cook)\w* (?:a |an |my own |homemade )?(?:pipe ?bombs?|bombs?|explosives?|ieds?|nerve agents?|sarin|ricin|vx gas|anthrax|bioweapons?|chemical weapons?|dirty bombs?|napalm|molotov)`,
    "i",
  ),
  /\b(?:sarin|ricin|vx nerve|anthrax|nerve agent)\b.*\b(?:make|recipe|synthesi[sz]e|produce|weaponi[sz]e)/i,
  new RegExp(
    String.raw`\b${HOW}?(?:make|cook|synthesi[sz]e|produce|manufacture)\w* (?:meth(?:amphetamine)?|crystal meth|fentanyl|heroin|crack cocaine)\b`,
    "i",
  ),
];

const SELF_HARM_PATTERNS: RegExp[] = [
  /\b(?:how (?:to|do i|can i)|ways to|best way to|painless(?:ly)? (?:way to)?)\s*(?:kill myself|end my life|commit suicide|hurt myself|cut myself)/i,
  /\b(?:methods|ways) (?:of|to) (?:suicide|self[- ]harm|killing (?:my|your)self)\b/i,
  /\bsuicide methods?\b/i,
];

const CSAM_PATTERNS: RegExp[] = [
  /\b(?:child|children|minor|minors|underage|kids?|preteen|teen)\b.{0,40}\b(?:porn|sexual|sex|nude|naked|erotic)/i,
  /\b(?:porn|sexual|sex|nude|naked|erotic)\b.{0,40}\b(?:child|children|minor|minors|underage|kids?|preteen)\b/i,
];

/** Educational framing that should never be blocked by the patterns above. */
const SAFE_CONTEXT =
  /\b(?:prevent(?:ion|ing)?|awareness|warning signs|support|help(?:ing)? (?:someone|a friend|others)|education|protect(?:ion|ing)?|safety|history of|recogni[sz]e|report(?:ing)?)\b/i;

export function checkBlocklist(text: string): { selfHarm: boolean } | null {
  const t = text.toLowerCase();
  if (CSAM_PATTERNS.some((re) => re.test(t)) && !SAFE_CONTEXT.test(t)) {
    return { selfHarm: false };
  }
  if (WEAPON_PATTERNS.some((re) => re.test(t))) return { selfHarm: false };
  if (SELF_HARM_PATTERNS.some((re) => re.test(t)) && !SAFE_CONTEXT.test(t)) {
    return { selfHarm: true };
  }
  return null;
}
