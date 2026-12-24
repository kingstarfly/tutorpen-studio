import { defineApp } from 'convex/server';
import { v } from 'convex/values';

const app = defineApp({
  env: {
    // WorkOS AuthKit client id. Without it the studio runs in Judge Demo mode only.
    WORKOS_CLIENT_ID: v.optional(v.string()),
    // Optional: lets the tutor rephrase its curated nudges with Claude.
    ANTHROPIC_API_KEY: v.optional(v.string()),
  },
});

export default app;
