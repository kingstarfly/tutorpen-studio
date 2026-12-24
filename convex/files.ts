import { ConvexError, v } from 'convex/values';
import { mutation } from './_generated/server';
import { ownedPage, requireOwner } from './access';

const MAX_PHOTOS = 6;
const MAX_BYTES = 8 * 1024 * 1024;
const demoKey = v.optional(v.string());

// Convex File Storage: the browser uploads the worksheet photo straight to
// this short-lived URL, then `addPhotoPage` files it into the notebook.
export const generateUploadUrl = mutation({
  args: { demoKey },
  handler: async (ctx, args) => {
    const owner = await requireOwner(ctx, args.demoKey);
    const notebook = await ctx.db
      .query('notebooks')
      .withIndex('by_owner', (q) => q.eq('ownerKey', owner.key))
      .first();
    if (!notebook) throw new ConvexError('Open your notebook first.');
    const pages = await ctx.db
      .query('pages')
      .withIndex('by_notebook', (q) => q.eq('notebookId', notebook._id))
      .take(40);
    if (pages.filter((p) => p.kind === 'photo').length >= MAX_PHOTOS)
      throw new ConvexError('The photo queue is full. Remove a page first.');
    return await ctx.storage.generateUploadUrl();
  },
});

export const addPhotoPage = mutation({
  args: { demoKey, storageId: v.id('_storage'), title: v.string() },
  handler: async (ctx, args) => {
    const owner = await requireOwner(ctx, args.demoKey);
    const notebook = await ctx.db
      .query('notebooks')
      .withIndex('by_owner', (q) => q.eq('ownerKey', owner.key))
      .first();
    // A stored photo belongs to the one page it was filed under.
    const filed = await ctx.db
      .query('pages')
      .withIndex('by_photo', (q) => q.eq('photoId', args.storageId))
      .first();
    if (filed) throw new ConvexError('That photo is already in a notebook.');
    const file = await ctx.db.system.get('_storage', args.storageId);
    const pages = notebook
      ? await ctx.db
          .query('pages')
          .withIndex('by_notebook', (q) => q.eq('notebookId', notebook._id))
          .take(40)
      : [];
    const problem = !notebook
      ? 'Open your notebook first.'
      : !file ||
          !file.contentType?.startsWith('image/') ||
          file.size > MAX_BYTES
        ? 'Choose a photo under 8 MB.'
        : pages.filter((p) => p.kind === 'photo').length >= MAX_PHOTOS
          ? 'The photo queue is full. Remove a page first.'
          : null;
    if (problem || !notebook) {
      if (file) await ctx.storage.delete(args.storageId);
      throw new ConvexError(problem ?? 'Open your notebook first.');
    }
    const title = args.title.trim().slice(0, 40) || 'Worksheet photo';
    const pageId = await ctx.db.insert('pages', {
      notebookId: notebook._id,
      kind: 'photo',
      title,
      photoId: args.storageId,
      status: 'open',
      attempt: 1,
      bars: [],
    });
    await ctx.db.insert('events', {
      notebookId: notebook._id,
      pageId,
      kind: 'photo',
      text: `Added a worksheet photo: “${title}”.`,
      assisted: false,
    });
    await ctx.db.patch('notebooks', notebook._id, { activePageId: pageId });
    return pageId;
  },
});

export const removePhotoPage = mutation({
  args: { demoKey, pageId: v.id('pages') },
  handler: async (ctx, args) => {
    const { page, notebook } = await ownedPage(ctx, args.demoKey, args.pageId);
    if (page.kind !== 'photo')
      throw new ConvexError('Only photo pages can be removed.');
    for (const table of ['strokes', 'events'] as const) {
      const rows = await ctx.db
        .query(table)
        .withIndex('by_page', (q) => q.eq('pageId', page._id))
        .take(400);
      for (const row of rows) await ctx.db.delete(table, row._id);
    }
    if (page.photoId) await ctx.storage.delete(page.photoId);
    await ctx.db.delete('pages', page._id);
    if (notebook.activePageId === page._id) {
      const next = await ctx.db
        .query('pages')
        .withIndex('by_notebook', (q) => q.eq('notebookId', notebook._id))
        .first();
      await ctx.db.patch('notebooks', notebook._id, {
        activePageId: next?._id,
      });
    }
  },
});
