import { useEffect, useRef, useState, type PointerEvent } from 'react';

export type InkStroke = { _id: string; color: string; points: number[] };

const SCALE = 1000;

function path(points: number[]): string {
  let d = '';
  for (let i = 0; i < points.length; i += 2) {
    d += `${i === 0 ? 'M' : 'L'}${(points[i]! * SCALE).toFixed(1)} ${(points[i + 1]! * SCALE).toFixed(1)}`;
  }
  // A single tap still leaves a dot.
  return points.length === 2 ? `${d}l0.1 0` : d;
}

// Ink is stored in page-width units, so the same stroke lands on the same
// word on a phone, a desktop spread and the Parent View.
export function InkLayer({
  strokes,
  color,
  active,
  label,
  onStroke,
}: {
  strokes: InkStroke[];
  color: string;
  active: boolean;
  label: string;
  onStroke?: (points: number[]) => void;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [aspect, setAspect] = useState(1.4);
  const [live, setLive] = useState<number[] | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const box = node.getBoundingClientRect();
      if (box.width > 0) setAspect(box.height / box.width);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const at = (event: PointerEvent<SVGSVGElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    return [
      (event.clientX - box.left) / box.width,
      (event.clientY - box.top) / box.width,
    ];
  };

  const drawing = active && onStroke;
  return (
    <svg
      ref={ref}
      className={`ink-layer${drawing ? ' is-drawing' : ''}`}
      viewBox={`0 0 ${SCALE} ${SCALE * aspect}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      data-strokes={strokes.length}
      onPointerDown={
        drawing
          ? (event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setLive(at(event));
            }
          : undefined
      }
      onPointerMove={
        drawing
          ? (event) => {
              if (!live || live.length >= 1200) return;
              const [x, y] = at(event);
              const dx = x - live.at(-2)!;
              const dy = y - live.at(-1)!;
              if (dx * dx + dy * dy > 0.00002) setLive([...live, x, y]);
            }
          : undefined
      }
      onPointerUp={
        drawing
          ? () => {
              if (live) onStroke(live);
              setLive(null);
            }
          : undefined
      }
      onPointerCancel={() => setLive(null)}
    >
      {strokes.map((stroke) => (
        <path key={stroke._id} d={path(stroke.points)} stroke={stroke.color} />
      ))}
      {live && <path d={path(live)} stroke={color} />}
    </svg>
  );
}
