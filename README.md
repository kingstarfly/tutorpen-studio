# TutorPen Studio

An open-book learning studio for primary maths: the pupil's page on the left, a live bar-model thinking sheet on the right, and a Parent View that follows along in real time. Built for Build Break on Convex, WorkOS AuthKit, Sentry and Claude. See [hackathon.md](hackathon.md) for the partner-to-source map and a one-minute tour.

## Run it

```sh
nvm use            # Node 24
pnpm install
npx convex dev     # creates a dev deployment, provisions AuthKit, writes .env.local
pnpm dev           # http://localhost:5173 opens in Judge Demo mode
```

## Check it

```sh
pnpm check && pnpm format:check
pnpm test          # bar-model engine, tutor rules, Convex functions
pnpm test:e2e      # Playwright: desktop 1440x900, phone 320x568 (Chromium + WebKit)
```

## Ship it

```sh
npx convex deploy --cmd 'pnpm build'   # pushes functions, builds against production
npx wrangler deploy                    # static assets to Cloudflare Workers
```

Secrets (`ANTHROPIC_API_KEY`, WorkOS keys) live only in the Convex deployment's environment. All practice content is fictional.
