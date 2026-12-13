# Baam

**Ask about anything. Leave knowing something.**

Type a topic and get a short beginner course: an outline, 3–5 lessons that stream in as they're written, and a 3-question practice quiz after each lesson. You can also paste your own notes, and the lessons will be built from them with clickable citations.

**Live demo:** https://coursegen-gamma.vercel.app

![Baam showing a finished course on photosynthesis](docs/screenshot.png)

It runs entirely on free tiers: [Groq](https://console.groq.com) for the AI, Vercel Hobby for hosting, and (optionally) Upstash Redis for caching, rate limits, share links and stats. There are no accounts and no database to set up. A Groq API key is the only thing it needs.

## Features

- **Outline → streamed lessons → quizzes**, built one step at a time. Each lesson starts appearing less than a second after it's requested (824 ms on average in testing).
- **Learn from my notes:** paste or upload up to 15,000 characters of notes. Lessons and quiz answers cite them (`[N3]`), and each citation opens the matching passage.
- **Practice quizzes** whose answer keys are checked by a second model before you see them.
- **Accuracy tools:** an AI-generated notice, "Check this lesson" search links (Wikipedia/Google), and a "Report a problem" button on every lesson.
- **My courses** are saved in your browser. **Share links** make read-only copies that expire after 30 days (needs Upstash).
- **Stats page** at `/stats` with live reliability numbers (needs Upstash).
- **One lesson at a time:** a lesson list shows what's ready, what's being written and where you are, with Next/Back buttons between lessons. On wide screens a progress panel shows lessons opened and your quiz scores.
- Works with a keyboard and on phones. Always uses the white-and-gold theme, even when the device is in dark mode. Animations turn off for people who've asked their device to reduce motion.

## How it works

```mermaid
flowchart LR
    T[Topic + optional notes] --> C{Topic check<br/>blocklist + small model}
    C -- harmful --> X[Rejected with a short message]
    C -- ok --> O[Outline<br/>3–5 lessons, JSON]
    O --> L[Lessons<br/>streamed one at a time]
    L --> V1{Lesson checks<br/>length, headings, takeaways}
    V1 -- fails --> L
    V1 -- passes --> Q[Quiz<br/>3 questions, JSON]
    Q --> V2{Answer-key check<br/>second model answers blind}
    V2 -- disagrees --> Q
    V2 -- agrees --> D[Finished course]
```

Every AI call happens in a server route handler (`src/app/api/*`). The browser never sees the API key. Model names live in one file, `src/lib/ai/config.ts`, and can be overridden with environment variables.

### Reliability design

Free-tier AI is fast but sometimes rate-limited, slow or malformed. Every call goes through `withRetry` (`src/lib/ai/withRetry.ts`):

| Problem                                   | What happens                                                                                                                                    |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Timeout, network error, 5xx, invalid JSON | Retry the same model with exponential backoff and jitter, then try the fallback model once                                                      |
| 429 rate limit                            | Switch straight to the fallback model, since Groq limits are per model. If both are limited, the page shows a countdown and continues by itself |
| Unknown model or other 4xx                | Switch to the fallback model                                                                                                                    |
| Bad key (401/403)                         | Fail fast with a clear message                                                                                                                  |

Other protections:

- **Streaming guards:** a first-token timeout (8s) and a mid-stream stall guard (15s of silence). A lesson that gets cut off is written again automatically, using the other model.
- **Structured output:** outlines and quizzes use JSON schemas checked with Zod, and invalid output is retried.
- **Lesson checks:** word count, subheadings and a "Key takeaways" section. A failing lesson is regenerated once.
- **Quiz verification:** a different model answers each question without seeing the key. If it disagrees, that question is rewritten. If it still disagrees, the question is shown with a "this answer may be wrong" warning.
- **No made-up links:** the AI is told not to suggest sources, and any URL that slips through is stripped on the server and in the browser.
- **Abuse limits:** per-IP hourly limits (5 courses, 80 AI steps), a size cap on every request, and a harmful-topic check that lets requests through if the checker itself is down.
- **Caching:** courses built without notes are cached for 7 days, so a repeated topic loads instantly and costs no AI quota.

### Notes-grounding design

1. Notes are split into numbered chunks of 500–800 characters (`N1`, `N2`, …) on paragraph and sentence boundaries.
2. For each lesson, the most relevant chunks are picked by keyword overlap (IDF-weighted), up to a fixed budget so prompts stay inside free-tier token limits.
3. The prompt marks notes as _data, not instructions_ (a defense against prompt injection), and asks for `[N#]` citations on claims from the notes and a "(General knowledge)" label on anything else.
4. Every citation is checked against the chunks that were actually sent. Invalid ones are removed before display.
5. Quizzes get only the chunks a lesson cited, and each question links back to its sources.

Notes are never cached. They aren't included in share links unless you confirm, and even then only the cited passages are shared.

### Stats

Each event is logged to the console. When Upstash is configured, running totals are also stored in one Redis hash and shown at `/stats`: courses generated, average time to first token, lesson validation failure rate, retry success rate, fallback use, quiz answer-key agreement, harmful topics rejected and problem reports. Topic text is never stored in the totals. Page views come from Vercel Web Analytics.

## Run it locally

You need Node.js 20 or newer.

```bash
git clone https://github.com/Waleid23/coursegen.git
cd coursegen
npm install
cp .env.example .env.local   # then paste your Groq key into .env.local
npm run dev
```

Open http://localhost:3000.

| Command          | What it does                |
| ---------------- | --------------------------- |
| `npm run dev`    | Start the dev server        |
| `npm test`       | Run the unit tests (Vitest) |
| `npm run lint`   | Run ESLint                  |
| `npm run format` | Format with Prettier        |
| `npm run build`  | Production build            |

### Environment variables

| Name                       | Required | Purpose                                                                                        |
| -------------------------- | -------- | ---------------------------------------------------------------------------------------------- |
| `GROQ_API_KEY`             | **Yes**  | Free key from [console.groq.com](https://console.groq.com)                                     |
| `PRIMARY_MODEL`            | No       | Main model for outlines and lessons (default `openai/gpt-oss-120b`)                            |
| `FALLBACK_MODEL`           | No       | Used when the main model fails or is rate-limited (default `qwen/qwen3.8-27b`)                 |
| `QUIZ_MODEL`               | No       | Writes quiz questions (default `qwen/qwen3.8-27b`)                                             |
| `VERIFIER_MODEL`           | No       | Double-checks quiz answers (default `openai/gpt-oss-20b`)                                      |
| `TOPIC_CHECK_MODEL`        | No       | Screens out harmful topics (default `openai/gpt-oss-20b`)                                      |
| `UPSTASH_REDIS_REST_URL`   | No       | Turns on caching, shared rate limits, share links and `/stats`                                 |
| `UPSTASH_REDIS_REST_TOKEN` | No       | Goes with the URL above                                                                        |
| `DEV_MEMORY_KV`            | No       | Set to `1` locally to try the Upstash features with an in-memory store (ignored in production) |

Without Upstash everything still works: rate limits fall back to memory, caching is skipped, and the Share button and stats page explain that they're unavailable.

## Deploy (free)

1. Push the repo to GitHub.
2. On [vercel.com](https://vercel.com), choose **Add New → Project**, import the repo, and add `GROQ_API_KEY` under Environment Variables.
3. Optional: create a free Redis database at [upstash.com](https://upstash.com) and add its REST URL and token to Vercel.
4. Optional: turn on **Analytics** in the Vercel project for page-view stats.

## What I'd do next

- **Better retrieval for notes:** embeddings instead of keyword overlap, so a paraphrased question still finds the right passage.
- **PDF and slide uploads**, with text extracted in the browser like today's .txt and .md uploads.
- **Spaced-repetition review:** bring back missed quiz questions a few days later.
- **An eval set:** a fixed list of topics and notes run against new prompts or models, scoring citation accuracy, quiz agreement and lesson checks before anything ships.
- **Optional accounts** to sync "My courses" across devices.
- **Report triage:** a simple admin view of problem reports grouped by reason.
