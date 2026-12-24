import { useState, type PointerEvent } from 'react';
import { Plus, Trash2, Undo2 } from 'lucide-react';
import {
  GRID_COLUMNS,
  GRID_ROWS,
  MAX_BARS,
  applyStep,
  canApply,
  formatFraction,
  openUnits,
  relabelLastPart,
  remainingFraction,
  segmentsOf,
  shadeOneMore,
  snapNewBar,
  undoStep,
  unshadeOne,
  type Bar,
} from '../shared/barModel';

const U = 24;
const CUTS = [2, 3, 4, 5, 6, 8, 10];
const TINTS = ['#d9ecad', '#f3d9a4', '#c9dff0', '#ecc7c0'];

export type BarChange = (bars: Bar[], move?: string, merge?: boolean) => void;

function BarShape({
  bar,
  selected,
  onUnit,
  onSelect,
}: {
  bar: Bar;
  selected: boolean;
  onUnit?: (shaded: boolean) => void;
  onSelect?: () => void;
}) {
  const segments = segmentsOf(bar);
  const width = bar.length * U;
  const x0 = bar.x * U;
  const y0 = bar.y * U;
  let cursor = 0;
  const groups = new Map<number, { from: number; to: number; label: string }>();
  const shapes = segments.map((segment, index) => {
    const w = (segment.width.n / segment.width.d) * width;
    const x = x0 + cursor;
    cursor += w;
    if (segment.shaded) {
      const group = groups.get(segment.group);
      groups.set(segment.group, {
        from: group?.from ?? x,
        to: x + w,
        label: segment.label,
      });
    }
    return (
      <rect
        key={index}
        className={`unit${segment.shaded ? ' is-shaded' : ''}`}
        x={x}
        y={y0}
        width={w}
        height={U * 2}
        fill={segment.shaded ? TINTS[segment.group % TINTS.length] : '#fffef9'}
        onClick={onUnit && (() => onUnit(segment.shaded))}
      />
    );
  });
  const open = segments.filter((s) => !s.shaded).length;
  return (
    <g
      className={`bar${selected ? ' is-selected' : ''}`}
      data-bar={bar.id}
      data-units={segments.length}
      data-open={open}
      onPointerDown={onSelect}
    >
      <path
        className="brace"
        d={`M${x0} ${y0 - 8}v-6h${width}v6`}
        fill="none"
      />
      <text className="bar-total handwriting" x={x0 + width / 2} y={y0 - 20}>
        {bar.total === null ? '?' : bar.total} {bar.label}
      </text>
      {shapes}
      {[...groups.entries()].map(([group, g]) => (
        <text
          key={group}
          className="part-label handwriting"
          x={(g.from + g.to) / 2}
          y={y0 + U * 2 + 20}
        >
          {g.label || 'part'}
        </text>
      ))}
      <rect
        className="bar-outline"
        x={x0}
        y={y0}
        width={width}
        height={U * 2}
        fill="none"
      />
    </g>
  );
}

// The Singapore bar-model manipulative: draw and snap bars, cut the open part
// into equal units, shade parts off, and cut again so only what is left is
// subdivided. All rules live in shared/barModel.ts.
export function BarBoard({
  bars,
  onChange,
  drawing = false,
  compact = false,
  noun,
}: {
  bars: Bar[];
  onChange?: BarChange;
  drawing?: boolean;
  compact?: boolean;
  noun: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{
    from: [number, number];
    to: [number, number];
  } | null>(null);
  const selected = bars.find((b) => b.id === selectedId) ?? bars[0];
  const last = selected?.steps.at(-1);
  const open = selected ? openUnits(selected) : 0;

  const update = (next: Bar, move?: string, merge?: boolean) => {
    if (!onChange || next === selected) return;
    onChange(
      bars.map((b) => (b.id === next.id ? next : b)),
      move,
      merge,
    );
  };
  const shade = () => {
    if (!selected) return;
    const next = shadeOneMore(
      selected,
      last?.kind === 'shade' ? last.label : '',
    );
    const step = next.steps.at(-1);
    if (next === selected || step?.kind !== 'shade') return;
    update(
      next,
      `Shaded ${step.units} of ${open + (last?.kind === 'shade' ? last.units : 0)} open units${step.label ? ` for the ${step.label}` : ''}.`,
      true,
    );
  };
  const unshade = () => selected && update(unshadeOne(selected));
  const addBar = (place?: { x: number; y: number; length: number }) => {
    if (!onChange || bars.length >= MAX_BARS) return;
    const spot =
      place ??
      snapNewBar(bars, { x: 2, y: 2 }, { x: 18, y: 2 }) ??
      snapNewBar(bars, { x: 2, y: 8 }, { x: 18, y: 8 });
    if (!spot) return;
    const id = `bar-${Date.now().toString(36)}`;
    onChange(
      [...bars, { id, label: noun, total: null, steps: [], ...spot }],
      'Drew a new bar for a whole.',
    );
    setSelectedId(id);
  };

  const grid = (event: PointerEvent<SVGSVGElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    return [
      ((event.clientX - box.left) / box.width) * GRID_COLUMNS,
      ((event.clientY - box.top) / box.height) * GRID_ROWS,
    ];
  };
  const canDraw = drawing && onChange && !compact;
  const view =
    compact && selected
      ? `${(selected.x - 0.5) * U} ${(selected.y - 1.9) * U} ${(selected.length + 1) * U} ${5.2 * U}`
      : `0 0 ${GRID_COLUMNS * U} ${GRID_ROWS * U}`;

  return (
    <div className={`bar-board${compact ? ' is-compact' : ''}`}>
      <svg
        className={`bar-canvas${canDraw ? ' is-drawing' : ''}`}
        viewBox={view}
        role="group"
        aria-label="Bar model"
        onPointerDown={
          canDraw
            ? (event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                setDraft({ from: grid(event), to: grid(event) });
              }
            : undefined
        }
        onPointerMove={
          canDraw && draft
            ? (event) => setDraft({ ...draft, to: grid(event) })
            : undefined
        }
        onPointerUp={
          canDraw && draft
            ? () => {
                const spot = snapNewBar(
                  bars,
                  { x: draft.from[0], y: draft.from[1] },
                  { x: draft.to[0], y: draft.to[1] },
                );
                setDraft(null);
                if (spot) addBar(spot);
              }
            : undefined
        }
      >
        <defs>
          <pattern
            id="grid-dots"
            width={U}
            height={U}
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r="1" fill="#c9cdbd" />
          </pattern>
        </defs>
        {!compact && (
          <rect
            width={GRID_COLUMNS * U}
            height={GRID_ROWS * U}
            fill="url(#grid-dots)"
          />
        )}
        {bars
          .filter((b) => !compact || b.id === selected?.id)
          .map((b) => (
            <BarShape
              key={b.id}
              bar={b}
              selected={!compact && bars.length > 1 && b.id === selected?.id}
              onSelect={
                onChange && !canDraw ? () => setSelectedId(b.id) : undefined
              }
              onUnit={
                onChange && !canDraw && b.id === selected?.id
                  ? (shaded) => (shaded ? unshade() : shade())
                  : undefined
              }
            />
          ))}
        {draft && (
          <rect
            className="bar-draft"
            x={Math.min(draft.from[0], draft.to[0]) * U}
            y={Math.round(draft.from[1]) * U}
            width={Math.abs(draft.to[0] - draft.from[0]) * U}
            height={U * 2}
          />
        )}
        {bars.length === 0 && !draft && (
          <text
            className="bar-empty handwriting"
            x={GRID_COLUMNS * U * 0.5}
            y={U * 4}
          >
            {onChange
              ? 'Draw a bar for the whole amount.'
              : 'No bar drawn yet.'}
          </text>
        )}
      </svg>

      {selected && (
        <p className="bar-readout" aria-live="polite">
          {selected.steps.length === 0
            ? 'One whole bar. Not cut yet.'
            : `${open} equal ${open === 1 ? 'unit' : 'units'} open · ${formatFraction(remainingFraction(selected))} of the bar`}
        </p>
      )}

      {onChange && (
        <div className="bar-tools">
          {selected ? (
            <>
              <div
                className="tool-row"
                role="group"
                aria-label="Cut the open part into equal units"
              >
                <span className="tool-label">Cut what is open into</span>
                {CUTS.map((parts) => (
                  <button
                    key={parts}
                    className="chip"
                    disabled={!canApply(selected, { kind: 'cut', parts })}
                    aria-label={`Cut into ${parts}`}
                    onClick={() =>
                      update(
                        applyStep(selected, { kind: 'cut', parts }),
                        `Cut the open part of the bar into ${parts} equal parts.`,
                      )
                    }
                  >
                    {parts}
                  </button>
                ))}
              </div>
              <div className="tool-row">
                <button
                  className="chip wide"
                  disabled={
                    !canApply(selected, { kind: 'shade', units: 1, label: '' })
                  }
                  onClick={shade}
                >
                  Shade a unit
                </button>
                <button
                  className="chip wide"
                  disabled={last?.kind !== 'shade'}
                  onClick={unshade}
                >
                  Unshade
                </button>
                <button
                  className="chip icon"
                  disabled={selected.steps.length === 0}
                  aria-label="Undo last bar step"
                  onClick={() =>
                    update(undoStep(selected), 'Undid the last bar step.')
                  }
                >
                  <Undo2 size={16} />
                </button>
              </div>
              <div className="tool-row fields">
                <label>
                  <span>Whole</span>
                  <input
                    inputMode="numeric"
                    value={selected.total ?? ''}
                    placeholder="?"
                    aria-label="Amount for the whole bar"
                    onChange={(event) => {
                      const total = Number(
                        event.target.value.replace(/\D/g, '').slice(0, 6),
                      );
                      update({ ...selected, total: total > 0 ? total : null });
                    }}
                  />
                </label>
                <label>
                  <span>Shaded part is for</span>
                  <input
                    value={last?.kind === 'shade' ? last.label : ''}
                    disabled={last?.kind !== 'shade'}
                    placeholder="name it"
                    maxLength={24}
                    aria-label="Name the shaded part"
                    onChange={(event) =>
                      update(relabelLastPart(selected, event.target.value))
                    }
                  />
                </label>
              </div>
            </>
          ) : null}
          {(!compact || bars.length === 0) && (
            <div className="tool-row">
              <button
                className="chip wide"
                disabled={bars.length >= MAX_BARS}
                onClick={() => addBar()}
              >
                <Plus size={15} />{' '}
                {bars.length === 0 ? 'Draw the whole bar' : 'Add a bar'}
              </button>
              {selected && (
                <button
                  className="chip wide"
                  onClick={() =>
                    onChange(
                      bars.filter((b) => b.id !== selected.id),
                      'Rubbed out a bar.',
                    )
                  }
                >
                  <Trash2 size={15} /> Rub out bar
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
