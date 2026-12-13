import "server-only";
import { createGroq } from "@ai-sdk/groq";

/** Groq client. The key is read on the server only and never sent to the browser. */
export const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });

export function hasGroqKey(): boolean {
  return Boolean(process.env.GROQ_API_KEY);
}
