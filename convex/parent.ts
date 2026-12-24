import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { pageContent, pageSummaries } from './pageData';

// The Parent View is read-only and keyed by the notebook's share code. It
// re-renders on every stroke, bar move, hint and retry the pupil makes.
export const view = query({
  args: { shareCode: v.string(), pageId: v.optional(v.id('pages')) },
  handler: async (ctx, args) => {
    const notebook = await ctx.db
      .query('notebooks')
      .withIndex('by_share_code', (q) => q.eq('shareCode', args.shareCode))
      .unique();
    if (!notebook) return null;
    const pages = await pageSummaries(ctx, notebook);
    const wanted = args.pageId ?? notebook.activePageId ?? pages[0]?._id;
    const page = wanted ? await ctx.db.get('pages', wanted) : null;
    const recent = await ctx.db
      .query('events')
      .withIndex('by_notebook', (q) => q.eq('notebookId', notebook._id))
      .order('desc')
      .take(60);
    return {
      learnerName: notebook.learnerName,
      mode: notebook.mode,
      livePageId: notebook.activePageId ?? null,
      pages,
      page:
        page && page.notebookId === notebook._id
          ? await pageContent(ctx, page)
          : null,
      independent: recent.filter(
        (e) => e.kind === 'answer' && e.correct && !e.assisted,
      ).length,
      helped: recent.filter((e) => e.kind === 'hint' || e.kind === 'why')
        .length,
    };
  },
});

// A signed-in parent keeps a shared notebook on their account.
export const follow = mutation({
  args: { shareCode: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError('Sign in to keep this notebook.');
    const notebook = await ctx.db
      .query('notebooks')
      .withIndex('by_share_code', (q) => q.eq('shareCode', args.shareCode))
      .unique();
    if (!notebook)
      throw new ConvexError('That notebook link is no longer active.');
    const userKey = `workos:${identity.subject}`;
    const existing = await ctx.db
      .query('follows')
      .withIndex('by_user_notebook', (q) =>
        q.eq('userKey', userKey).eq('notebookId', notebook._id),
      )
      .first();
    if (!existing)
      await ctx.db.insert('follows', { userKey, notebookId: notebook._id });
  },
});

export const following = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const rows = await ctx.db
      .query('follows')
      .withIndex('by_user', (q) =>
        q.eq('userKey', `workos:${identity.subject}`),
      )
      .take(20);
    const notebooks = await Promise.all(
      rows.map((row) => ctx.db.get('notebooks', row.notebookId)),
    );
    return notebooks.flatMap((n) =>
      n ? [{ learnerName: n.learnerName, shareCode: n.shareCode }] : [],
    );
  },
});
