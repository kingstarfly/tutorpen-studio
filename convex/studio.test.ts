/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');
const judge = 'judge-key-0123456789abcdefgh';
const other = 'other-key-0123456789abcdefgh';

async function open(t: ReturnType<typeof convexTest>, demoKey = judge) {
  await t.mutation(api.studio.enter, { demoKey });
  const notebook = (await t.query(api.studio.notebook, { demoKey }))!;
  return { notebook, pageId: notebook.pages[0]!._id };
}

describe('studio backend', () => {
  it('opens a rich Judge Demo notebook with no account', async () => {
    const t = convexTest(schema, modules);
    const { notebook, pageId } = await open(t);
    expect(notebook.mode).toBe('demo');
    expect(notebook.pages.map((p) => p.lesson)).toEqual([
      'stickers',
      'buns',
      'ribbon',
    ]);
    const page = (await t.query(api.studio.page, { demoKey: judge, pageId }))!;
    expect(page.bars[0]!.steps).toHaveLength(2);
    expect(page.events.map((e) => e.kind)).toEqual(['opened', 'mark', 'bar']);
    // Entering again reuses the same notebook.
    await t.mutation(api.studio.enter, { demoKey: judge });
    expect((await t.query(api.studio.notebook, { demoKey: judge }))!._id).toBe(
      notebook._id,
    );
  });

  it('keeps one notebook private from another browser and from no key', async () => {
    const t = convexTest(schema, modules);
    const { pageId } = await open(t);
    await open(t, other);
    expect(
      await t.query(api.studio.page, { demoKey: other, pageId }),
    ).toBeNull();
    expect(await t.query(api.studio.notebook, {})).toBeNull();
    await expect(
      t.mutation(api.studio.addStroke, {
        demoKey: other,
        pageId,
        surface: 'page',
        color: '#2f3a36',
        points: [0.1, 0.1, 0.2, 0.2],
      }),
    ).rejects.toThrow(/not in your notebook/);
    await expect(
      t.mutation(api.studio.enter, { demoKey: 'short' }),
    ).rejects.toThrow();
  });

  it('gives a signed-in WorkOS user their own account notebook', async () => {
    const t = convexTest(schema, modules);
    const asParent = t.withIdentity({ subject: 'user_01', givenName: 'Wei' });
    await asParent.mutation(api.studio.enter, {});
    const notebook = (await asParent.query(api.studio.notebook, {}))!;
    expect(notebook.mode).toBe('account');
    expect(notebook.learnerName).toBe('Wei');
  });

  it('streams ink, bars and the trail to the Parent View', async () => {
    const t = convexTest(schema, modules);
    const { notebook, pageId } = await open(t);
    await t.mutation(api.studio.addStroke, {
      demoKey: judge,
      pageId,
      surface: 'thinking',
      color: '#2c5d8f',
      points: [0.1, 0.1, 0.2, 0.25],
    });
    const page = (await t.query(api.studio.page, { demoKey: judge, pageId }))!;
    await t.mutation(api.studio.saveBars, {
      demoKey: judge,
      pageId,
      bars: [
        {
          ...page.bars[0]!,
          steps: [
            ...page.bars[0]!.steps,
            { kind: 'cut', parts: 5 },
            // Not allowed by the engine: more units than are open.
            { kind: 'shade', units: 99, label: 'friend' },
          ],
        },
      ],
      move: 'Cut the open part of the bar into 5 equal parts.',
    });
    const view = (await t.query(api.parent.view, {
      shareCode: notebook.shareCode,
    }))!;
    expect(view.page!.strokes).toHaveLength(1);
    expect(view.page!.bars[0]!.steps).toHaveLength(3);
    expect(view.page!.events.at(-1)!.text).toMatch(/into 5 equal parts/);
    expect(await t.query(api.parent.view, { shareCode: 'nope' })).toBeNull();
  });

  it('separates answers after help from independent retries', async () => {
    const t = convexTest(schema, modules);
    const { pageId, notebook } = await open(t);
    await t.action(api.tutor.ask, { demoKey: judge, pageId, move: 'hint' });
    const helped = await t.mutation(api.studio.submitAnswer, {
      demoKey: judge,
      pageId,
      answer: '84',
    });
    expect(helped.correct).toBe(false);
    let page = (await t.query(api.studio.page, { demoKey: judge, pageId }))!;
    expect(page.events.at(-2)).toMatchObject({
      kind: 'hint',
      assisted: true,
      source: 'curated',
    });
    expect(page.events.at(-1)).toMatchObject({
      kind: 'answer',
      assisted: true,
      correct: false,
    });

    await t.mutation(api.studio.retry, { demoKey: judge, pageId });
    await t.mutation(api.studio.submitAnswer, {
      demoKey: judge,
      pageId,
      answer: '108',
    });
    page = (await t.query(api.studio.page, { demoKey: judge, pageId }))!;
    expect(page.bars).toEqual([]);
    expect(page.events.at(-1)).toMatchObject({
      kind: 'answer',
      assisted: false,
      correct: true,
    });
    const view = (await t.query(api.parent.view, {
      shareCode: notebook.shareCode,
    }))!;
    expect(view.independent).toBe(1);
    expect(view.helped).toBe(1);
  });

  it('files a worksheet photo from Convex File Storage and rejects non-images', async () => {
    const t = convexTest(schema, modules);
    await open(t);
    const photo = await t.run((ctx) =>
      ctx.storage.store(new Blob(['fake'], { type: 'image/png' })),
    );
    const pageId = await t.mutation(api.files.addPhotoPage, {
      demoKey: judge,
      storageId: photo,
      title: 'Homework 7',
    });
    const notebook = (await t.query(api.studio.notebook, { demoKey: judge }))!;
    const page = notebook.pages.find((p) => p._id === pageId)!;
    expect(page.kind).toBe('photo');
    expect(page.photoUrl).toBeTruthy();
    const text = await t.run((ctx) =>
      ctx.storage.store(new Blob(['x'], { type: 'text/plain' })),
    );
    await expect(
      t.mutation(api.files.addPhotoPage, {
        demoKey: judge,
        storageId: text,
        title: 'x',
      }),
    ).rejects.toThrow(/photo under 8 MB/);
    // Another notebook cannot file, and so later delete, the same photo.
    await open(t, other);
    await expect(
      t.mutation(api.files.addPhotoPage, {
        demoKey: other,
        storageId: photo,
        title: 'copy',
      }),
    ).rejects.toThrow(/already in a notebook/);
    expect(await t.run((ctx) => ctx.storage.getUrl(photo))).toBeTruthy();
    await t.mutation(api.files.removePhotoPage, { demoKey: judge, pageId });
    expect(
      (await t.query(api.studio.notebook, { demoKey: judge }))!.pages,
    ).toHaveLength(3);
  });
});
