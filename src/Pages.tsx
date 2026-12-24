import type { ReactNode } from 'react';
import { Flag, Shapes } from 'lucide-react';
import { lessons, isLessonKey, type Lesson } from '../shared/lessons';
import type { Bar } from '../shared/barModel';
import { BarBoard, type BarChange } from './BarBoard';
import { BranchTree } from './BranchTree';
import { InkLayer } from './InkLayer';
import type { PageContent, PageSummary, Tool } from './types';

export function lessonOf(page: PageSummary | undefined): Lesson | null {
  return page?.lesson && isLessonKey(page.lesson) ? lessons[page.lesson] : null;
}

type InkProps = {
  content: PageContent | null | undefined;
  tool: Tool;
  ink: string;
  onStroke?: (surface: 'page' | 'thinking', points: number[]) => void;
};

function Ink({
  surface,
  content,
  tool,
  ink,
  onStroke,
}: InkProps & { surface: 'page' | 'thinking' }) {
  return (
    <InkLayer
      strokes={(content?.strokes ?? []).filter((s) => s.surface === surface)}
      color={ink}
      active={tool === 'pen'}
      label={
        surface === 'page'
          ? 'Ink on the worked page'
          : 'Ink on the thinking sheet'
      }
      onStroke={onStroke && ((points) => onStroke(surface, points))}
    />
  );
}

// Left page: the pupil's own page, shown exactly as they left it. The tutor
// never rewrites it; it only flags the first line where the thinking turns.
export function WorkedPage({
  page,
  onMark,
  markOpen = false,
  flap,
  ...inkProps
}: InkProps & {
  page: PageSummary;
  onMark?: () => void;
  markOpen?: boolean;
  flap?: ReactNode;
}) {
  const lesson = lessonOf(page);
  if (!lesson) {
    return (
      <article
        className="page photo-page"
        aria-label={`Photo page: ${page.title}`}
      >
        <div className="page-inner">
          <p className="eyebrow">PHOTO QUEUE / {page.title}</p>
          {page.photoUrl ? (
            <img src={page.photoUrl} alt={`Worksheet photo: ${page.title}`} />
          ) : (
            <p className="quiet">This photo is still arriving.</p>
          )}
        </div>
        <Ink surface="page" {...inkProps} />
      </article>
    );
  }
  const mark = (label: string) =>
    onMark && (
      <button
        className="margin-mark"
        aria-expanded={markOpen}
        aria-label={label}
        onClick={onMark}
      >
        {lesson.independent ? <Shapes size={15} /> : <Flag size={15} />}
      </button>
    );
  return (
    <article
      className="page worked-page"
      aria-label={`Worked page: ${lesson.title}`}
    >
      <div className="page-inner">
        <p className="eyebrow">
          TUTORPEN ORIGINALS / {lesson.number}
          {page.attempt > 1 ? ` · attempt ${page.attempt}` : ''}
        </p>
        <h2 className="paper-heading">{lesson.heading}</h2>
        <p className={`question${lesson.independent ? ' is-anchor' : ''}`}>
          {lesson.question}
          {lesson.independent && mark('Model this question on a bar')}
        </p>
        {lesson.independent && flap}
        {lesson.working.length > 0 ? (
          <ol className="working handwriting">
            {lesson.working.map((line, index) => (
              <li key={index} className={line.marked ? 'is-marked' : undefined}>
                <span className="line-text">{line.text}</span>
                {line.note && <span className="line-note">{line.note}</span>}
                {line.marked &&
                  mark('Tutor mark on line 3: open the tracing flap')}
                {line.marked && flap}
              </li>
            ))}
          </ol>
        ) : (
          <div className="working-space" aria-hidden="true">
            <span className="handwriting">Your working</span>
          </div>
        )}
      </div>
      <Ink surface="page" {...inkProps} />
    </article>
  );
}

// Right page: the live thinking sheet with the bar-model manipulative, its
// branching view, and free ink on top.
export function ThinkingSheet({
  page,
  onBars,
  ...inkProps
}: InkProps & { page: PageSummary; onBars?: BarChange }) {
  const lesson = lessonOf(page);
  const bars: Bar[] = inkProps.content?.bars ?? [];
  return (
    <article
      className="page thinking-page"
      aria-label="Thinking sheet"
      aria-busy={!inkProps.content}
    >
      <div className="page-inner">
        <p className="eyebrow">THINKING SHEET / LIVE</p>
        <h2 className="paper-heading">Show the whole.</h2>
        <BarBoard
          bars={bars}
          onChange={inkProps.content ? onBars : undefined}
          drawing={inkProps.tool === 'bar'}
          noun={lesson?.given.noun ?? ''}
        />
        <BranchTree bar={bars[0]} />
      </div>
      <Ink surface="thinking" {...inkProps} />
    </article>
  );
}
