import { ConvexError, v } from 'convex/values';
import {
  action,
  env,
  internalMutation,
  internalQuery,
} from './_generated/server';
import { internal } from './_generated/api';
import { ownedPage } from './access';
import { MAX_EVENTS } from './pageData';
import { describeBar } from '../shared/barModel';
import { isLessonKey, lessons } from '../shared/lessons';
import {
  TUTOR_SYSTEM,
  acceptModelNudge,
  nextHint,
  readBar,
  whyNote,
} from '../shared/tutor';

export const TUTOR_MODEL = 'claude-haiku-4-5-20251001';
const GLOBAL_CALLS = 400;
const NOTEBOOK_CALLS = 8;

const move = v.union(v.literal('hint'), v.literal('why'), v.literal('read'));
const demoKey = v.optional(v.string());

export const context = internalQuery({
  args: { demoKey, pageId: v.id('pages'), move },
  handler: async (ctx, args) => {
    const { page } = await ownedPage(ctx, args.demoKey, args.pageId);
    if (!page.lesson || !isLessonKey(page.lesson)) {
      throw new ConvexError(
        'The tutor only reads TutorPen practice pages for now.',
      );
    }
    const lesson = lessons[page.lesson];
    const events = (
      await ctx.db
        .query('events')
        .withIndex('by_page', (q) => q.eq('pageId', page._id))
        .order('desc')
        .take(MAX_EVENTS)
    ).reverse();
    const sinceRetry = events.slice(
      events.findLastIndex((e) => e.kind === 'retry') + 1,
    );
    const hints = sinceRetry.filter((e) => e.kind === 'hint').length;
    const nudge =
      args.move === 'hint'
        ? nextHint(lesson, hints)
        : args.move === 'why'
          ? whyNote(lesson)
          : readBar(lesson, page.bars[0]);
    return {
      lessonKey: lesson.key,
      attempt: page.attempt,
      nudge,
      prompt: [
        '<pupil_page>',
        `Question: ${lesson.question}`,
        `Pupil working: ${lesson.working.map((l) => l.text).join(' | ') || 'none yet'}`,
        `Bar model: ${page.bars.map(describeBar).join(' ') || 'no bar drawn yet'}`,
        '</pupil_page>',
        `Nudge to rephrase: ${nudge}`,
      ].join('\n'),
    };
  },
});

// Reserves one model call against the notebook and the global ceiling.
export const reserve = internalMutation({
  args: { demoKey, pageId: v.id('pages') },
  handler: async (ctx, args) => {
    const { notebook } = await ownedPage(ctx, args.demoKey, args.pageId);
    const budget = await ctx.db.query('aiBudget').first();
    if (
      notebook.aiCalls >= NOTEBOOK_CALLS ||
      (budget?.calls ?? 0) >= GLOBAL_CALLS
    ) {
      return false;
    }
    await ctx.db.patch('notebooks', notebook._id, {
      aiCalls: notebook.aiCalls + 1,
    });
    if (budget)
      await ctx.db.patch('aiBudget', budget._id, { calls: budget.calls + 1 });
    else await ctx.db.insert('aiBudget', { calls: 1 });
    return true;
  },
});

export const record = internalMutation({
  args: {
    demoKey,
    pageId: v.id('pages'),
    move,
    attempt: v.number(),
    text: v.string(),
    source: v.union(v.literal('curated'), v.literal('model')),
  },
  handler: async (ctx, args) => {
    const { page } = await ownedPage(ctx, args.demoKey, args.pageId);
    // A nudge that arrives after a fresh attempt began belongs to the old one.
    if (page.attempt !== args.attempt) return;
    await ctx.db.insert('events', {
      notebookId: page.notebookId,
      pageId: page._id,
      kind: args.move,
      text: args.text,
      assisted: true,
      source: args.source,
    });
  },
});

async function rephrase(
  apiKey: string,
  prompt: string,
): Promise<string | null> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: TUTOR_MODEL,
      max_tokens: 120,
      system: TUTOR_SYSTEM,
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as {
    content?: { type: string; text?: string }[];
  };
  return (
    body.content?.find((part) => part.type === 'text')?.text?.trim() ?? null
  );
}

// The tutor's move. The curated nudge is always the source of truth; Claude
// may only rephrase it, and its wording is dropped if it leaks a number.
export const ask = action({
  args: { demoKey, pageId: v.id('pages'), move },
  handler: async (ctx, args): Promise<{ source: 'curated' | 'model' }> => {
    const { lessonKey, attempt, nudge, prompt } = await ctx.runQuery(
      internal.tutor.context,
      args,
    );
    let text = nudge;
    let source: 'curated' | 'model' = 'curated';
    const apiKey = env.ANTHROPIC_API_KEY;
    const { demoKey, pageId } = args;
    if (
      apiKey &&
      (await ctx.runMutation(internal.tutor.reserve, { demoKey, pageId }))
    ) {
      try {
        const reworded = await rephrase(apiKey, prompt);
        if (reworded && acceptModelNudge(lessons[lessonKey], reworded)) {
          text = reworded;
          source = 'model';
        }
      } catch {
        // The curated nudge stands when the model is slow or unavailable.
      }
    }
    await ctx.runMutation(internal.tutor.record, {
      ...args,
      attempt,
      text,
      source,
    });
    return { source };
  },
});
