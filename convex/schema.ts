import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export const barStep = v.union(
  v.object({ kind: v.literal('cut'), parts: v.number() }),
  v.object({ kind: v.literal('shade'), units: v.number(), label: v.string() }),
);

export const bar = v.object({
  id: v.string(),
  label: v.string(),
  total: v.union(v.number(), v.null()),
  x: v.number(),
  y: v.number(),
  length: v.number(),
  steps: v.array(barStep),
});

export const surface = v.union(v.literal('page'), v.literal('thinking'));

export const eventKind = v.union(
  v.literal('opened'),
  v.literal('mark'),
  v.literal('hint'),
  v.literal('why'),
  v.literal('read'),
  v.literal('bar'),
  v.literal('answer'),
  v.literal('retry'),
  v.literal('photo'),
);

export default defineSchema({
  // One notebook per learner. `ownerKey` is `workos:<subject>` for an AuthKit
  // account or `demo:<random browser key>` for a Judge Demo notebook.
  notebooks: defineTable({
    ownerKey: v.string(),
    mode: v.union(v.literal('demo'), v.literal('account')),
    learnerName: v.string(),
    shareCode: v.string(),
    activePageId: v.optional(v.id('pages')),
    aiCalls: v.number(),
  })
    .index('by_owner', ['ownerKey'])
    .index('by_share_code', ['shareCode'])
    .index('by_mode', ['mode']),

  pages: defineTable({
    notebookId: v.id('notebooks'),
    kind: v.union(v.literal('lesson'), v.literal('photo')),
    lesson: v.optional(v.string()),
    title: v.string(),
    photoId: v.optional(v.id('_storage')),
    status: v.union(v.literal('open'), v.literal('tried'), v.literal('solved')),
    attempt: v.number(),
    bars: v.array(bar),
  })
    .index('by_notebook', ['notebookId'])
    .index('by_photo', ['photoId']),

  // Ink. Points are a flat [x0, y0, x1, y1, ...] list in page-width units.
  strokes: defineTable({
    pageId: v.id('pages'),
    surface,
    color: v.string(),
    points: v.array(v.number()),
  }).index('by_page', ['pageId']),

  // The evidence trail the Parent View reads. `assisted` separates what the
  // tutor contributed from what the pupil did alone.
  events: defineTable({
    notebookId: v.id('notebooks'),
    pageId: v.id('pages'),
    kind: eventKind,
    text: v.string(),
    assisted: v.boolean(),
    correct: v.optional(v.boolean()),
    source: v.optional(v.union(v.literal('curated'), v.literal('model'))),
  })
    .index('by_page', ['pageId'])
    .index('by_notebook', ['notebookId']),

  // A signed-in parent keeps the notebooks they were invited to.
  follows: defineTable({
    userKey: v.string(),
    notebookId: v.id('notebooks'),
  })
    .index('by_user', ['userKey'])
    .index('by_user_notebook', ['userKey', 'notebookId']),

  // One row: a hard global ceiling on model calls so a public demo cannot spend.
  aiBudget: defineTable({ calls: v.number() }),
});
