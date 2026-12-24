import { describe, expect, it } from 'vitest';
import {
  applyStep,
  branchesOf,
  canApply,
  formatFraction,
  openUnits,
  remainingFraction,
  segmentsOf,
  shadeOneMore,
  smallestUnitsInWhole,
  snapNewBar,
  undoStep,
  unshadeOne,
  valueOf,
  type Bar,
} from './barModel';

const bar = (steps: Bar['steps'] = []): Bar => ({
  id: 'b1',
  label: 'stickers',
  total: 240,
  x: 2,
  y: 2,
  length: 16,
  steps,
});

describe('bar model', () => {
  it('starts as one whole', () => {
    expect(segmentsOf(bar())).toHaveLength(1);
    expect(formatFraction(remainingFraction(bar()))).toBe('1');
  });

  it('cuts into equal units and shades a part off', () => {
    const b = applyStep(applyStep(bar(), { kind: 'cut', parts: 4 }), {
      kind: 'shade',
      units: 1,
      label: 'brother',
    });
    expect(segmentsOf(b).map((s) => s.shaded)).toEqual([true, false, false, false]);
    expect(formatFraction(remainingFraction(b))).toBe('3/4');
  });

  it('subdivides only the remaining units on the next cut', () => {
    const b = bar([
      { kind: 'cut', parts: 4 },
      { kind: 'shade', units: 1, label: 'brother' },
      { kind: 'cut', parts: 5 },
    ]);
    const segments = segmentsOf(b);
    // The shaded quarter stays one piece; each of the 3 open quarters becomes 5.
    expect(segments).toHaveLength(16);
    expect(formatFraction(segments[0]!.width)).toBe('1/4');
    expect(formatFraction(segments[1]!.width)).toBe('1/20');
    expect(openUnits(b)).toBe(15);
    expect(smallestUnitsInWhole(b)).toBe(20);
  });

  it('does not subdivide when the remainder already divides evenly', () => {
    const b = bar([
      { kind: 'cut', parts: 3 },
      { kind: 'shade', units: 1, label: 'morning' },
      { kind: 'cut', parts: 2 },
    ]);
    expect(openUnits(b)).toBe(2);
    expect(segmentsOf(b)).toHaveLength(3);
  });

  it('keeps the remainder as the whole for the next branch', () => {
    const b = bar([
      { kind: 'cut', parts: 4 },
      { kind: 'shade', units: 1, label: 'brother' },
      { kind: 'cut', parts: 5 },
      { kind: 'shade', units: 6, label: 'friend' },
    ]);
    const tree = branchesOf(b);
    const [brother, rest] = tree.children;
    expect(formatFraction(brother!.ofWhole)).toBe('1/4');
    const [friend, left] = rest!.children;
    expect(formatFraction(friend!.share)).toBe('2/5');
    expect(valueOf(240, friend!.ofWhole)).toBe(72);
    expect(valueOf(240, left!.ofWhole)).toBe(108);
  });

  it('refuses steps that make no sense', () => {
    expect(canApply(bar(), { kind: 'shade', units: 1, label: '' })).toBe(false);
    expect(canApply(bar(), { kind: 'cut', parts: 1 })).toBe(false);
    expect(canApply(bar(), { kind: 'cut', parts: 13 })).toBe(false);
    const cut = bar([{ kind: 'cut', parts: 4 }]);
    expect(canApply(cut, { kind: 'shade', units: 4, label: '' })).toBe(false);
    expect(applyStep(cut, { kind: 'shade', units: 9, label: '' })).toBe(cut);
  });

  it('shades one unit per tap and undoes cleanly', () => {
    let b = bar([{ kind: 'cut', parts: 5 }]);
    b = shadeOneMore(shadeOneMore(b, 'friend'), 'friend');
    expect(b.steps.at(-1)).toEqual({ kind: 'shade', units: 2, label: 'friend' });
    b = unshadeOne(b);
    expect(openUnits(b)).toBe(4);
    b = unshadeOne(b);
    expect(b.steps).toHaveLength(1);
    expect(undoStep(b).steps).toHaveLength(0);
  });

  it('never shades the last open unit by tapping', () => {
    let b = bar([{ kind: 'cut', parts: 2 }]);
    b = shadeOneMore(shadeOneMore(b, 'a'), 'a');
    expect(openUnits(b)).toBe(1);
  });

  it('snaps a drawn bar to the grid and to existing bars', () => {
    expect(snapNewBar([], { x: 2.3, y: 2.2 }, { x: 14.6, y: 2.9 })).toEqual({
      x: 2,
      y: 2,
      length: 13,
    });
    const second = snapNewBar([bar()], { x: 2.8, y: 2.4 }, { x: 10.2, y: 3 });
    expect(second?.x).toBe(2);
    expect(second!.y).toBeGreaterThanOrEqual(5);
    expect(snapNewBar([], { x: 3, y: 3 }, { x: 3.4, y: 3 })).toBeNull();
  });
});
