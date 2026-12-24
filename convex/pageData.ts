import type { Doc } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';

export const MAX_STROKES = 400;
export const MAX_EVENTS = 200;

export async function pageSummaries(ctx: QueryCtx, notebook: Doc<'notebooks'>) {
  const pages = await ctx.db
    .query('pages')
    .withIndex('by_notebook', (q) => q.eq('notebookId', notebook._id))
    .take(40);
  return await Promise.all(
    pages.map(async (page) => ({
      _id: page._id,
      kind: page.kind,
      lesson: page.lesson ?? null,
      title: page.title,
      status: page.status,
      attempt: page.attempt,
      photoUrl: page.photoId ? await ctx.storage.getUrl(page.photoId) : null,
    })),
  );
}

export async function pageContent(ctx: QueryCtx, page: Doc<'pages'>) {
  const [strokes, events] = await Promise.all([
    ctx.db
      .query('strokes')
      .withIndex('by_page', (q) => q.eq('pageId', page._id))
      .take(MAX_STROKES),
    ctx.db
      .query('events')
      .withIndex('by_page', (q) => q.eq('pageId', page._id))
      .order('desc')
      .take(MAX_EVENTS),
  ]);
  return {
    pageId: page._id,
    bars: page.bars,
    strokes: strokes.map((s) => ({
      _id: s._id,
      surface: s.surface,
      color: s.color,
      points: s.points,
    })),
    events: events.reverse().map((e) => ({
      _id: e._id,
      at: e._creationTime,
      kind: e.kind,
      text: e.text,
      assisted: e.assisted,
      correct: e.correct ?? null,
      source: e.source ?? null,
    })),
  };
}
