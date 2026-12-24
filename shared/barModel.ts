// Pure Singapore bar-model engine shared by the studio UI and the Convex backend.
// A bar is a whole. The pupil cuts what is still open into equal units, shades
// a part off, then cuts again: only the units that remain are subdivided.

export type BarStep =
  | { kind: 'cut'; parts: number }
  | { kind: 'shade'; units: number; label: string };

export type Bar = {
  id: string;
  label: string;
  total: number | null;
  x: number;
  y: number;
  length: number;
  steps: BarStep[];
};

export type Fraction = { n: number; d: number };

export type Segment = {
  width: Fraction;
  shaded: boolean;
  group: number;
  label: string;
};

export type Branch = {
  label: string;
  share: Fraction;
  ofWhole: Fraction;
  children: Branch[];
  taken: boolean;
};

export const MAX_PARTS = 12;
export const MAX_SEGMENTS = 60;
export const MAX_STEPS = 12;
export const MAX_BARS = 4;
export const GRID_COLUMNS = 20;
export const GRID_ROWS = 10;

function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

export function fraction(n: number, d: number): Fraction {
  const g = gcd(n, d) || 1;
  return { n: n / g, d: d / g };
}

function add(a: Fraction, b: Fraction): Fraction {
  return fraction(a.n * b.d + b.n * a.d, a.d * b.d);
}

export function formatFraction(f: Fraction): string {
  if (f.n === 0) return '0';
  if (f.d === 1) return String(f.n);
  return `${f.n}/${f.d}`;
}

export function segmentsOf(bar: Pick<Bar, 'steps'>): Segment[] {
  let segments: Segment[] = [
    { width: fraction(1, 1), shaded: false, group: -1, label: '' },
  ];
  let group = 0;
  for (const step of bar.steps) {
    const open = segments.filter((s) => !s.shaded);
    if (step.kind === 'cut') {
      // Cutting r open units into `parts` equal parts splits each open unit
      // into parts / gcd(r, parts) pieces. Shaded units are left untouched.
      const pieces = step.parts / gcd(open.length, step.parts);
      segments = segments.flatMap((s) =>
        s.shaded
          ? [s]
          : Array.from({ length: pieces }, () => ({
              ...s,
              width: fraction(s.width.n, s.width.d * pieces),
            })),
      );
    } else {
      let left = step.units;
      const current = group;
      segments = segments.map((s) => {
        if (s.shaded || left === 0) return s;
        left -= 1;
        return { ...s, shaded: true, group: current, label: step.label };
      });
      group += 1;
    }
  }
  return segments;
}

export function openUnits(bar: Pick<Bar, 'steps'>): number {
  return segmentsOf(bar).filter((s) => !s.shaded).length;
}

export function remainingFraction(bar: Pick<Bar, 'steps'>): Fraction {
  return segmentsOf(bar)
    .filter((s) => !s.shaded)
    .reduce((sum, s) => add(sum, s.width), fraction(0, 1));
}

export function canApply(bar: Pick<Bar, 'steps'>, step: BarStep): boolean {
  if (bar.steps.length >= MAX_STEPS) return false;
  const segments = segmentsOf(bar);
  const open = segments.filter((s) => !s.shaded).length;
  if (step.kind === 'cut') {
    if (!Number.isInteger(step.parts)) return false;
    if (step.parts < 2 || step.parts > MAX_PARTS || open === 0) return false;
    const pieces = step.parts / gcd(open, step.parts);
    return segments.length - open + open * pieces <= MAX_SEGMENTS;
  }
  if (!Number.isInteger(step.units)) return false;
  // A part can only be shaded off units that have been cut, and something
  // must stay open so there is always a remainder to reason about.
  return bar.steps.length > 0 && step.units >= 1 && step.units < open;
}

export function applyStep<T extends Pick<Bar, 'steps'>>(
  bar: T,
  step: BarStep,
): T {
  if (!canApply(bar, step)) return bar;
  return { ...bar, steps: [...bar.steps, step] };
}

// Tapping units shades them one at a time: consecutive taps grow the same part.
export function shadeOneMore<T extends Pick<Bar, 'steps'>>(
  bar: T,
  label: string,
): T {
  const last = bar.steps.at(-1);
  if (last?.kind === 'shade') {
    const before = { ...bar, steps: bar.steps.slice(0, -1) };
    return applyStep(before, { ...last, units: last.units + 1 }) === before
      ? bar
      : { ...bar, steps: [...before.steps, { ...last, units: last.units + 1 }] };
  }
  return applyStep(bar, { kind: 'shade', units: 1, label });
}

export function unshadeOne<T extends Pick<Bar, 'steps'>>(bar: T): T {
  const last = bar.steps.at(-1);
  if (last?.kind !== 'shade') return bar;
  const steps = bar.steps.slice(0, -1);
  return {
    ...bar,
    steps: last.units > 1 ? [...steps, { ...last, units: last.units - 1 }] : steps,
  };
}

export function relabelLastPart<T extends Pick<Bar, 'steps'>>(
  bar: T,
  label: string,
): T {
  const last = bar.steps.at(-1);
  if (last?.kind !== 'shade') return bar;
  return { ...bar, steps: [...bar.steps.slice(0, -1), { ...last, label }] };
}

export function undoStep<T extends Pick<Bar, 'steps'>>(bar: T): T {
  return { ...bar, steps: bar.steps.slice(0, -1) };
}

// The branching view: each shaded part branches off the whole it was taken
// from, and the other branch is the remainder that the next step works on.
export function branchesOf(bar: Pick<Bar, 'steps' | 'label'>): Branch {
  const root: Branch = {
    label: bar.label || 'whole',
    share: fraction(1, 1),
    ofWhole: fraction(1, 1),
    children: [],
    taken: false,
  };
  let node = root;
  let open = 1;
  for (const step of bar.steps) {
    if (step.kind === 'cut') {
      open *= step.parts / gcd(open, step.parts);
      continue;
    }
    if (step.units >= open) break;
    const share = fraction(step.units, open);
    const rest = fraction(open - step.units, open);
    const part: Branch = {
      label: step.label || 'part',
      share,
      ofWhole: fraction(share.n * node.ofWhole.n, share.d * node.ofWhole.d),
      children: [],
      taken: true,
    };
    const remainder: Branch = {
      label: 'what is left',
      share: rest,
      ofWhole: fraction(rest.n * node.ofWhole.n, rest.d * node.ofWhole.d),
      children: [],
      taken: false,
    };
    node.children = [part, remainder];
    node = remainder;
    open -= step.units;
  }
  return root;
}

// Number of equal smallest pieces the whole bar would hold, so pupils can
// reason "20 small units = 240".
export function smallestUnitsInWhole(bar: Pick<Bar, 'steps'>): number {
  return segmentsOf(bar).reduce((d, s) => (d * s.width.d) / gcd(d, s.width.d), 1);
}

export function valueOf(total: number | null, share: Fraction): number | null {
  if (total === null) return null;
  const value = (total * share.n) / share.d;
  return Number.isInteger(value) ? value : Math.round(value * 100) / 100;
}

export function snap(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

// A freshly drawn bar snaps to the grid, and its left edge snaps to the bars
// already on the sheet so comparison models line up.
export function snapNewBar(
  bars: Pick<Bar, 'x' | 'y' | 'length'>[],
  from: { x: number; y: number },
  to: { x: number; y: number },
): { x: number; y: number; length: number } | null {
  let x = snap(Math.min(from.x, to.x), 1, GRID_COLUMNS - 3);
  const end = snap(Math.max(from.x, to.x), 1, GRID_COLUMNS - 1);
  const aligned = bars.find((b) => Math.abs(b.x - x) <= 1);
  if (aligned) x = aligned.x;
  const length = Math.min(end - x, GRID_COLUMNS - 1 - x);
  if (length < 2) return null;
  let y = snap(from.y, 1, GRID_ROWS - 2);
  while (bars.some((b) => Math.abs(b.y - y) < 3) && y < GRID_ROWS - 2) y += 1;
  if (bars.some((b) => Math.abs(b.y - y) < 3)) return null;
  return { x, y, length };
}

export function describeBar(bar: Bar): string {
  const parts = segmentsOf(bar);
  const open = parts.filter((s) => !s.shaded).length;
  const steps = bar.steps
    .map((s) =>
      s.kind === 'cut'
        ? `cut what was open into ${s.parts} equal parts`
        : `shaded ${s.units} unit(s) for "${s.label || 'a part'}"`,
    )
    .join('; ');
  return `Bar "${bar.label || 'whole'}"${bar.total === null ? '' : ` (${bar.total})`}: ${
    steps || 'not cut yet'
  }. ${open} unit(s) still open, ${formatFraction(remainingFraction(bar))} of the whole.`;
}
