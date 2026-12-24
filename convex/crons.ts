import { cronJobs } from 'convex/server';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation } from './_generated/server';

const DEMO_LIFETIME_MS = 48 * 60 * 60 * 1000;

// Judge Demo notebooks are disposable: ink, events and uploaded photos are
// deleted two days after the notebook was created.
export const sweepDemos = internalMutation({
  args: {},
  handler: async (ctx) => {
    const stale = await ctx.db
      .query('notebooks')
      .withIndex('by_mode', (q) =>
        q.eq('mode', 'demo').lt('_creationTime', Date.now() - DEMO_LIFETIME_MS),
      )
      .take(25);
    for (const notebook of stale) {
      await ctx.scheduler.runAfter(0, internal.crons.purge, {
        notebookId: notebook._id,
      });
    }
  },
});

export const purge = internalMutation({
  args: { notebookId: v.id('notebooks') },
  handler: async (ctx, args) => {
    const pages = await ctx.db
      .query('pages')
      .withIndex('by_notebook', (q) => q.eq('notebookId', args.notebookId))
      .take(40);
    let more = false;
    for (const page of pages) {
      for (const table of ['strokes', 'events'] as const) {
        const rows = await ctx.db
          .query(table)
          .withIndex('by_page', (q) => q.eq('pageId', page._id))
          .take(150);
        for (const row of rows) await ctx.db.delete(table, row._id);
        more ||= rows.length === 150;
      }
    }
    if (more) {
      await ctx.scheduler.runAfter(0, internal.crons.purge, args);
      return;
    }
    for (const page of pages) {
      if (page.photoId) await ctx.storage.delete(page.photoId);
      await ctx.db.delete('pages', page._id);
    }
    const follows = await ctx.db.query('follows').take(200);
    for (const row of follows) {
      if (row.notebookId === args.notebookId)
        await ctx.db.delete('follows', row._id);
    }
    await ctx.db.delete('notebooks', args.notebookId);
  },
});

const crons = cronJobs();
crons.interval(
  'sweep judge demo notebooks',
  { hours: 1 },
  internal.crons.sweepDemos,
  {},
);
export default crons;
