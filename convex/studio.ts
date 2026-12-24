import { ConvexError, v } from 'convex/values';
import { mutation, query, type MutationCtx } from './_generated/server';
import type { Doc, Id } from './_generated/dataModel';
import { ownedPage, ownerOf, requireOwner, shareCode } from './access';
import {
  MAX_EVENTS,
  MAX_STROKES,
  pageContent,
  pageSummaries,
} from './pageData';
import { bar, surface } from './schema';
import {
  GRID_COLUMNS,
  GRID_ROWS,
  MAX_BARS,
  applyStep,
  type Bar,
} from '../shared/barModel';
import { isLessonKey, lessonOrder, lessons } from '../shared/lessons';
import { checkAnswer } from '../shared/tutor';

const demoKey = v.optional(v.string());
const INK = /^#[0-9a-f]{6}$/;

async function log(
  ctx: MutationCtx,
  page: Doc<'pages'>,
  event: Pick<Doc<'events'>, 'kind' | 'text' | 'assisted'> & {
    correct?: boolean;
  },
) {
  await ctx.db.insert('events', {
    notebookId: page.notebookId,
    pageId: page._id,
    ...event,
  });
}

// Opens the caller's notebook, creating it on first visit. Judge Demo
// notebooks start rich: a worked page with the tutor's mark and a bar already
// cut and shaded for the first part, so the next move is the interesting one.
export const enter = mutation({
  args: { demoKey },
  handler: async (ctx, args) => {
    const owner = await requireOwner(ctx, args.demoKey);
    const existing = await ctx.db
      .query('notebooks')
      .withIndex('by_owner', (q) => q.eq('ownerKey', owner.key))
      .first();
    if (existing) return existing._id;

    const notebookId = await ctx.db.insert('notebooks', {
      ownerKey: owner.key,
      mode: owner.mode,
      learnerName: owner.mode === 'demo' ? 'Aiden' : owner.name,
      shareCode: shareCode(),
      aiCalls: 0,
    });
    let first: Id<'pages'> | undefined;
    for (const key of lessonOrder) {
      const lesson = lessons[key];
      const seeded = key === 'stickers';
      const pageId = await ctx.db.insert('pages', {
        notebookId,
        kind: 'lesson',
        lesson: key,
        title: lesson.title,
        status: 'open',
        attempt: 1,
        bars: seeded
          ? [
              {
                id: 'bar-1',
                label: lesson.given.noun,
                total: lesson.given.whole,
                x: 2,
                y: 2,
                length: 16,
                steps: [
                  { kind: 'cut', parts: lesson.parts[0].d },
                  {
                    kind: 'shade',
                    units: lesson.parts[0].n,
                    label: lesson.parts[0].label,
                  },
                ],
              },
            ]
          : [],
      });
      if (!seeded) continue;
      first = pageId;
      const page = (await ctx.db.get('pages', pageId))!;
      await log(ctx, page, {
        kind: 'opened',
        text: 'Opened the worked page and re-read the question.',
        assisted: false,
      });
      await log(ctx, page, {
        kind: 'mark',
        text: 'Tutor marked line 3: the first line where the whole changes.',
        assisted: true,
      });
      await log(ctx, page, {
        kind: 'bar',
        text: `Drew one bar for ${lesson.given.whole}, cut it into 4 equal units and shaded 1 for the brother.`,
        assisted: false,
      });
    }
    await ctx.db.patch('notebooks', notebookId, { activePageId: first });
    return notebookId;
  },
});

export const notebook = query({
  args: { demoKey },
  handler: async (ctx, args) => {
    const owner = await ownerOf(ctx, args.demoKey);
    if (!owner) return null;
    const found = await ctx.db
      .query('notebooks')
      .withIndex('by_owner', (q) => q.eq('ownerKey', owner.key))
      .first();
    if (!found) return null;
    return {
      _id: found._id,
      mode: found.mode,
      learnerName: found.learnerName,
      shareCode: found.shareCode,
      activePageId: found.activePageId ?? null,
      pages: await pageSummaries(ctx, found),
    };
  },
});

export const page = query({
  args: { demoKey, pageId: v.id('pages') },
  handler: async (ctx, args) => {
    const owner = await ownerOf(ctx, args.demoKey);
    const found = await ctx.db.get('pages', args.pageId);
    const book = found && (await ctx.db.get('notebooks', found.notebookId));
    if (!owner || !found || !book || book.ownerKey !== owner.key) return null;
    return await pageContent(ctx, found);
  },
});

export const openPage = mutation({
  args: { demoKey, pageId: v.id('pages') },
  handler: async (ctx, args) => {
    const { page, notebook } = await ownedPage(ctx, args.demoKey, args.pageId);
    if (notebook.activePageId === page._id) return;
    await ctx.db.patch('notebooks', notebook._id, { activePageId: page._id });
    const seen = await ctx.db
      .query('events')
      .withIndex('by_page', (q) => q.eq('pageId', page._id))
      .first();
    if (!seen) {
      await log(ctx, page, {
        kind: 'opened',
        text: `Opened “${page.title}”.`,
        assisted: false,
      });
    }
  },
});

export const addStroke = mutation({
  args: {
    demoKey,
    pageId: v.id('pages'),
    surface,
    color: v.string(),
    points: v.array(v.number()),
  },
  handler: async (ctx, args) => {
    const { page } = await ownedPage(ctx, args.demoKey, args.pageId);
    const { points } = args;
    if (
      !INK.test(args.color) ||
      points.length < 2 ||
      points.length > 1200 ||
      points.length % 2 !== 0 ||
      points.some((p) => !Number.isFinite(p) || p < -0.05 || p > 3)
    ) {
      throw new ConvexError('That stroke could not be saved.');
    }
    const existing = await ctx.db
      .query('strokes')
      .withIndex('by_page', (q) => q.eq('pageId', page._id))
      .take(MAX_STROKES);
    if (existing.length >= MAX_STROKES) {
      throw new ConvexError('This page is full of ink. Start a fresh attempt.');
    }
    await ctx.db.insert('strokes', {
      pageId: page._id,
      surface: args.surface,
      color: args.color,
      points: points.map((p) => Math.round(p * 10000) / 10000),
    });
  },
});

export const undoStroke = mutation({
  args: { demoKey, pageId: v.id('pages'), surface: v.optional(surface) },
  handler: async (ctx, args) => {
    const { page } = await ownedPage(ctx, args.demoKey, args.pageId);
    const recent = await ctx.db
      .query('strokes')
      .withIndex('by_page', (q) => q.eq('pageId', page._id))
      .order('desc')
      .take(MAX_STROKES);
    const last = recent.find(
      (s) => !args.surface || s.surface === args.surface,
    );
    if (last) await ctx.db.delete('strokes', last._id);
  },
});

function validBars(input: Bar[]): Bar[] {
  if (input.length > MAX_BARS)
    throw new ConvexError('Too many bars on one sheet.');
  return input.map((raw) => {
    const total =
      raw.total !== null && Number.isFinite(raw.total) && raw.total > 0
        ? Math.min(raw.total, 1_000_000)
        : null;
    const base: Bar = {
      id: raw.id.slice(0, 24),
      label: raw.label.slice(0, 24),
      total,
      x: Math.min(GRID_COLUMNS - 3, Math.max(1, Math.round(raw.x))),
      y: Math.min(GRID_ROWS - 2, Math.max(1, Math.round(raw.y))),
      length: Math.min(GRID_COLUMNS - 2, Math.max(2, Math.round(raw.length))),
      steps: [],
    };
    // Replaying through the engine drops any step the rules do not allow.
    return raw.steps.reduce(
      (b, step) =>
        applyStep(
          b,
          step.kind === 'cut'
            ? step
            : { ...step, label: step.label.slice(0, 24) },
        ),
      base,
    );
  });
}

export const saveBars = mutation({
  args: {
    demoKey,
    pageId: v.id('pages'),
    bars: v.array(bar),
    move: v.optional(v.string()),
    // Repeated shading taps update one trail entry instead of adding many.
    merge: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { page } = await ownedPage(ctx, args.demoKey, args.pageId);
    await ctx.db.patch('pages', page._id, { bars: validBars(args.bars) });
    const move = args.move?.trim().slice(0, 160);
    if (!move) return;
    const events = await ctx.db
      .query('events')
      .withIndex('by_page', (q) => q.eq('pageId', page._id))
      .take(MAX_EVENTS);
    const last = events.at(-1);
    if (args.merge && last?.kind === 'bar' && last.text.startsWith('Shaded')) {
      await ctx.db.patch('events', last._id, { text: move });
    } else if (events.length < MAX_EVENTS) {
      await log(ctx, page, { kind: 'bar', text: move, assisted: false });
    }
  },
});

export const submitAnswer = mutation({
  args: { demoKey, pageId: v.id('pages'), answer: v.string() },
  handler: async (ctx, args) => {
    const { page } = await ownedPage(ctx, args.demoKey, args.pageId);
    if (!page.lesson || !isLessonKey(page.lesson)) {
      throw new ConvexError(
        'Photo pages are checked by a person, not the tutor.',
      );
    }
    const lesson = lessons[page.lesson];
    const answer = args.answer.trim().slice(0, 40);
    const verdict = checkAnswer(lesson, answer);
    const events = await ctx.db
      .query('events')
      .withIndex('by_page', (q) => q.eq('pageId', page._id))
      .take(MAX_EVENTS);
    // Help only counts against the current attempt.
    const lastRetry = events.findLastIndex((e) => e.kind === 'retry');
    const helped = events
      .slice(lastRetry + 1)
      .some((e) => e.assisted && e.kind !== 'mark');
    const how = helped ? 'after help' : 'with no help';
    await log(ctx, page, {
      kind: 'answer',
      text: `Wrote ${answer || 'no answer'} ${how}. ${verdict.text}`,
      assisted: helped,
      correct: verdict.correct,
    });
    await ctx.db.patch('pages', page._id, {
      status: verdict.correct ? 'solved' : 'tried',
    });
    return verdict;
  },
});

// A fresh, independent attempt: clean sheet, no hints carried over.
export const retry = mutation({
  args: { demoKey, pageId: v.id('pages') },
  handler: async (ctx, args) => {
    const { page } = await ownedPage(ctx, args.demoKey, args.pageId);
    const strokes = await ctx.db
      .query('strokes')
      .withIndex('by_page', (q) => q.eq('pageId', page._id))
      .take(MAX_STROKES);
    for (const stroke of strokes) {
      if (stroke.surface === 'thinking' || page.kind === 'lesson') {
        await ctx.db.delete('strokes', stroke._id);
      }
    }
    await ctx.db.patch('pages', page._id, {
      bars: [],
      status: 'open',
      attempt: page.attempt + 1,
    });
    await log(ctx, page, {
      kind: 'retry',
      text: `Started attempt ${page.attempt + 1} on a clean sheet.`,
      assisted: false,
    });
  },
});
