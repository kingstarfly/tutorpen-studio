import { describe, expect, it } from 'vitest';
import { lessons } from './lessons';
import { acceptModelNudge, checkAnswer, nextHint, readBar } from './tutor';
import type { Bar } from './barModel';

const bar = (steps: Bar['steps']): Bar => ({
  id: 'b',
  label: 'stickers',
  total: 240,
  x: 2,
  y: 2,
  length: 16,
  steps,
});

describe('tutor moves', () => {
  it('every fictional lesson has a consistent answer', () => {
    for (const lesson of Object.values(lessons)) {
      const [a, b] = lesson.parts;
      const rest = lesson.given.whole - (lesson.given.whole * a.n) / a.d;
      expect(rest - (rest * b.n) / b.d).toBe(lesson.answer);
    }
  });

  it('hints never contain the answer or the corrected working', () => {
    for (const lesson of Object.values(lessons)) {
      for (let i = 0; i < 5; i += 1) {
        const hint = nextHint(lesson, i);
        expect(hint).not.toMatch(new RegExp(`\\b${lesson.answer}\\b`));
        expect(acceptModelNudge(lesson, hint)).toBe(true);
      }
    }
  });

  it('recognises the wrong-whole answer without giving the right one', () => {
    const verdict = checkAnswer(lessons.stickers, '84');
    expect(verdict.correct).toBe(false);
    expect(verdict.text).not.toContain('108');
    expect(checkAnswer(lessons.stickers, '108 stickers').correct).toBe(true);
    expect(checkAnswer(lessons.stickers, '').correct).toBe(false);
    expect(checkAnswer(lessons.stickers, '10/8').correct).toBe(false);
    expect(checkAnswer(lessons.stickers, '1 08').correct).toBe(false);
  });

  it('reads the bar without solving it', () => {
    const l = lessons.stickers;
    expect(readBar(l, undefined)).toMatch(/Draw a bar/);
    expect(readBar(l, bar([{ kind: 'cut', parts: 4 }]))).toMatch(/Shade/);
    const afterFirst = bar([
      { kind: 'cut', parts: 4 },
      { kind: 'shade', units: 1, label: 'brother' },
    ]);
    expect(readBar(l, afterFirst)).toMatch(/new whole/);
    const wrong = bar([
      { kind: 'cut', parts: 5 },
      { kind: 'shade', units: 2, label: 'friend' },
    ]);
    expect(readBar(l, wrong)).toMatch(/Undo/);
    const done = bar([
      ...afterFirst.steps,
      { kind: 'cut', parts: 5 },
      { kind: 'shade', units: 6, label: 'friend' },
    ]);
    const text = readBar(l, done);
    expect(text).toMatch(/matches the story/);
    expect(text).not.toContain('108');
    const extra = bar([...done.steps, { kind: 'shade', units: 2, label: '' }]);
    expect(readBar(l, extra)).toMatch(/more shaded/);
  });

  it('rejects model wording that leaks numbers', () => {
    expect(acceptModelNudge(lessons.stickers, 'The answer is 108 stickers.')).toBe(false);
    expect(acceptModelNudge(lessons.stickers, '2/5 of 180 is 72, so try that.')).toBe(false);
    expect(acceptModelNudge(lessons.stickers, 'Which amount is 2/5 taken from?')).toBe(true);
  });
});
