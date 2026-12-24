import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  CircleHelp,
  Eye,
  Flag,
  Lightbulb,
  RectangleHorizontal,
  RotateCcw,
  X,
} from 'lucide-react';
import { concepts } from '../shared/lessons';
import type { Bar } from '../shared/barModel';
import type { TrailEvent } from './types';

const ICONS = {
  opened: BookOpen,
  mark: Flag,
  hint: Lightbulb,
  why: CircleHelp,
  read: Eye,
  bar: RectangleHorizontal,
  answer: Check,
  retry: RotateCcw,
  photo: Camera,
} as const;

function time(at: number): string {
  return new Date(at).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export type TutorMove = 'hint' | 'why' | 'read';

// The tutor and concept timeline. Every entry says whether the pupil did it
// alone or with the tutor, which is what the Parent View reports.
export function Timeline({
  events,
  bars,
  canAsk,
  hasMark,
  busy,
  onAsk,
  onAnswer,
  onRetry,
}: {
  events: TrailEvent[];
  bars: Bar[];
  canAsk: boolean;
  hasMark: boolean;
  busy?: boolean;
  onAsk?: (move: TutorMove) => void;
  onAnswer?: (answer: string) => void;
  onRetry?: () => void;
}) {
  const [answer, setAnswer] = useState('');
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [events.length]);

  const steps = bars[0]?.steps ?? [];
  const shades = steps.filter((s) => s.kind === 'shade').length;
  const lit = {
    whole: bars.length > 0,
    remainder: shades > 0,
    units: shades > 0 && steps.filter((s) => s.kind === 'cut').length > 1,
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!answer.trim()) return;
    onAnswer?.(answer);
    setAnswer('');
  };

  return (
    <section className="timeline" aria-label="Tutor and concept timeline">
      <ul className="concepts" aria-label="Concepts on this page">
        {concepts.map((concept) => (
          <li
            key={concept.key}
            className={lit[concept.key] ? 'is-lit' : undefined}
            title={concept.line}
          >
            <strong>{concept.name}</strong>
            <span>{concept.line}</span>
          </li>
        ))}
      </ul>

      <ol
        className="trail"
        ref={list}
        aria-live="polite"
        aria-label="Evidence trail"
      >
        {events.map((event) => {
          const Icon =
            event.kind === 'answer' && event.correct === false
              ? X
              : ICONS[event.kind];
          return (
            <li
              key={event._id}
              className={`trail-item kind-${event.kind}${event.assisted ? ' is-assisted' : ''}`}
            >
              <span className="trail-icon">
                <Icon size={14} />
              </span>
              <div>
                <p>{event.text}</p>
                <small>
                  {time(event.at)} ·{' '}
                  {event.assisted ? 'with the tutor' : 'on their own'}
                  {event.source === 'model' ? ' · Claude wording' : ''}
                </small>
              </div>
            </li>
          );
        })}
        {events.length === 0 && (
          <li className="quiet">Nothing on this page yet.</li>
        )}
      </ol>

      {onAsk && canAsk && (
        <div className="tutor-moves" role="group" aria-label="Ask the tutor">
          <button disabled={busy} onClick={() => onAsk('hint')}>
            <Lightbulb size={15} /> Nudge me
          </button>
          <button disabled={busy} onClick={() => onAsk('read')}>
            <Eye size={15} /> Read my bar
          </button>
          {hasMark && (
            <button disabled={busy} onClick={() => onAsk('why')}>
              <CircleHelp size={15} /> Why line 3?
            </button>
          )}
        </div>
      )}
      {onAnswer && canAsk && (
        <form className="answer" onSubmit={submit}>
          <label htmlFor="answer-input">My answer</label>
          <div>
            <input
              id="answer-input"
              className="handwriting"
              value={answer}
              maxLength={40}
              autoComplete="off"
              placeholder="write it here"
              onChange={(event) => setAnswer(event.target.value)}
            />
            <button type="submit">Check</button>
          </div>
          <button type="button" className="link" onClick={onRetry}>
            <RotateCcw size={14} /> Fresh attempt on a clean sheet
          </button>
        </form>
      )}
    </section>
  );
}
