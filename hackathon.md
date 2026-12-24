# TutorPen Studio · Build Break submission map

**Live:** https://tutorpen-studio.xingxiang-personal.workers.dev (opens straight into Judge Demo: no sign-in, no passphrase)

TutorPen Studio is an open-book learning studio for Singapore primary maths. The left page is the pupil's own working, untouched. The right page is a live thinking sheet with a Singapore bar-model manipulative: draw and snap a bar, cut it into equal units, shade a part off, then cut again so that only the remaining units are subdivided. A parent watches the same spread update live on another device, with every entry marked "on their own" or "with the tutor".

## Try it in 60 seconds

1. Open the live URL. You land in a seeded notebook on the worked page "Mei's stickers".
2. On the thinking sheet press **5** under "Cut what is open into": the three open quarters each split into five, the shaded quarter stays whole.
3. Click **Open Parent View** (or scan the QR code with a phone) and keep both windows visible. Shade units, draw with the pen, ask for a nudge: the Parent View follows in real time.
4. Add a worksheet photo in the photo queue: it uploads to Convex File Storage and appears on the Parent View.
5. Open page 02 for an independent retry. An answer with no nudges is recorded as unaided.
6. On a phone (320 px wide works), tap the flag on line 3: a translucent vellum flap unfolds under that line with a compact bar model.

## Partner technology → source files

### Convex (database, realtime sync, functions, file storage, scheduling)

| What | Where |
| --- | --- |
| Schema: notebooks, pages, strokes, events, follows, aiBudget, with indexes | `convex/schema.ts` |
| Typed environment variables | `convex/convex.config.ts` |
| Reactive queries for the studio (`notebook`, `page`) | `convex/studio.ts` |
| Mutations: `enter` (seeds Judge Demo), `addStroke`, `undoStroke`, `saveBars`, `submitAnswer`, `retry`, `openPage` | `convex/studio.ts` |
| Parent View: one reactive query (`view`) plus `follow` / `following` for signed-in parents | `convex/parent.ts` |
| Convex File Storage: `generateUploadUrl`, `addPhotoPage` (validates type and size via `_storage`), `removePhotoPage` | `convex/files.ts` |
| Action calling Claude, with internal query/mutations for context, budget and recording | `convex/tutor.ts` |
| Cron + scheduler: deletes Judge Demo notebooks and their files after 48 hours | `convex/crons.ts` |
| Access rules (WorkOS identity or Judge Demo key) | `convex/access.ts` |
| Backend tests with `convex-test` | `convex/studio.test.ts` |
| React client: `useQuery`, optimistic `useMutation`, `useAction`, upload | `src/useStudio.ts`, `src/ParentView.tsx` |

### WorkOS AuthKit (parent and student accounts)

| What | Where |
| --- | --- |
| Convex verifies AuthKit JWTs | `convex/auth.config.ts` |
| AuthKit environment provisioned and configured by the Convex CLI | `convex.json` |
| `AuthKitProvider` + `ConvexProviderWithAuthKit`, sign in / sign out | `src/auth.tsx` |
| Server-side identity → private account notebook; parents keep shared notebooks | `convex/access.ts`, `convex/parent.ts` |
| Judge Demo bypass: a random browser key stands in for an account | `src/session.ts`, `convex/access.ts` |

### Sentry (errors and traces)

| What | Where |
| --- | --- |
| SDK init, browser tracing, no replay and no default PII | `src/sentry.ts` |
| Error boundary around the whole app | `src/main.tsx` |
| Every Convex mutation/action wrapped in a span; failures reported with a `where` tag | `src/useStudio.ts` |

### AI models

| What | Where |
| --- | --- |
| Anthropic Claude Haiku 4.5 (`claude-haiku-4-5-20251001`) rephrases a curated nudge | `convex/tutor.ts` |
| System prompt and the guard that rejects any wording that leaks a number | `shared/tutor.ts` |
| Hard call ceilings per notebook and globally | `convex/tutor.ts` (`reserve`) |

The model never decides what is correct. Hints, the reading of the bar and answer checking are deterministic (`shared/tutor.ts`, `shared/barModel.ts`) and unit-tested; Claude only rewords, and the curated line is used whenever the model is unavailable or its wording fails the guard.

### Hosting

Static assets on Cloudflare Workers (`wrangler.jsonc`); everything dynamic is Convex.

## The product in the code

| What | Where |
| --- | --- |
| Bar-model engine (cut, shade, subdivide only the remainder, branching, snapping) | `shared/barModel.ts`, tests in `shared/barModel.test.ts` |
| Bar-model manipulative and branching view | `src/BarBoard.tsx`, `src/BranchTree.tsx` |
| Open-book spread, rail, timeline, phone vellum flap | `src/Studio.tsx`, `src/Pages.tsx`, `src/Rail.tsx`, `src/Timeline.tsx` |
| Ink that lands on the same word on every device | `src/InkLayer.tsx` |
| Fictional practice pages | `shared/lessons.ts` |
| Browser tests at 1440×900 and 320×568 (Chromium and WebKit) | `tests/browser/studio.spec.ts`, `playwright.config.ts` |
