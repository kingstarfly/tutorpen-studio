import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Hand,
  Lightbulb,
  ListTree,
  LogIn,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  RectangleHorizontal,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { BarBoard } from './BarBoard';
import { ThinkingSheet, WorkedPage, lessonOf } from './Pages';
import { Rail, parentUrl } from './Rail';
import { Timeline } from './Timeline';
import { useStudio, type Studio as StudioState } from './useStudio';
import { INKS, type Tool } from './types';

function usePhone(): boolean {
  const query = '(max-width: 820px)';
  const [phone, setPhone] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const listen = () => setPhone(media.matches);
    media.addEventListener('change', listen);
    return () => media.removeEventListener('change', listen);
  }, []);
  return phone;
}

function AccountButton({ studio }: { studio: StudioState }) {
  const { account } = studio;
  if (!account.configured) return null;
  return account.signedIn ? (
    <button className="top-button" onClick={account.signOut}>
      <LogOut size={15} /> <span>{account.name ?? 'Account'}</span>
    </button>
  ) : (
    <button
      className="top-button"
      onClick={account.signIn}
      title="Sign in with WorkOS AuthKit to keep a notebook"
    >
      <LogIn size={15} /> <span>Sign in</span>
    </button>
  );
}

function ToolTray({
  tool,
  ink,
  onTool,
  onInk,
  onUndo,
  bar,
}: {
  tool: Tool;
  ink: string;
  onTool: (tool: Tool) => void;
  onInk: (ink: string) => void;
  onUndo: () => void;
  bar: boolean;
}) {
  return (
    <div className="tool-tray" role="toolbar" aria-label="Pencil case">
      <button aria-pressed={tool === 'hand'} onClick={() => onTool('hand')}>
        <Hand size={17} /> <span>Move</span>
      </button>
      <button aria-pressed={tool === 'pen'} onClick={() => onTool('pen')}>
        <Pencil size={17} /> <span>Pen</span>
      </button>
      {bar && (
        <button aria-pressed={tool === 'bar'} onClick={() => onTool('bar')}>
          <RectangleHorizontal size={17} /> <span>Draw bar</span>
        </button>
      )}
      <span className="inks" role="group" aria-label="Ink colour">
        {INKS.map((color) => (
          <button
            key={color}
            className="ink-dot"
            aria-label={`Ink ${color}`}
            aria-pressed={ink === color}
            style={{ color }}
            onClick={() => {
              onInk(color);
              onTool('pen');
            }}
          />
        ))}
      </span>
      <button onClick={onUndo} aria-label="Undo last ink stroke">
        <Undo2 size={17} /> <span>Undo ink</span>
      </button>
    </div>
  );
}

// The vellum tracing flap: a translucent sheet that unfolds right under the
// marked line with the tutor's question and a compact bar model.
function VellumFlap({
  studio,
  onClose,
}: {
  studio: StudioState;
  onClose: () => void;
}) {
  const lesson = lessonOf(studio.page);
  const events = studio.content?.events ?? [];
  const said = events.findLast(
    (e) => e.kind === 'hint' || e.kind === 'why' || e.kind === 'read',
  );
  if (!lesson) return null;
  const [, second] = lesson.parts;
  return (
    <div className="vellum" role="region" aria-label="Tracing flap">
      <p className="vellum-say handwriting">
        {said?.text ??
          (lesson.independent
            ? 'Model the story on a bar before you calculate.'
            : `${second.n}/${second.d} of which amount? Show it on the bar.`)}
      </p>
      <BarBoard
        compact
        bars={studio.content?.bars ?? []}
        onChange={studio.bars}
        noun={lesson.given.noun}
      />
      <div className="vellum-actions">
        <button disabled={studio.busy} onClick={() => void studio.ask('read')}>
          Read my bar
        </button>
        <button onClick={onClose}>Fold away</button>
      </div>
    </div>
  );
}

function PhoneStudio({ studio }: { studio: StudioState }) {
  const [tool, setTool] = useState<Tool>('hand');
  const [flap, setFlap] = useState(false);
  const [sheet, setSheet] = useState<'pages' | 'trail' | null>(null);
  const scroller = useRef<HTMLElement>(null);
  const { notebook, page, content } = studio;

  useEffect(() => setFlap(false), [studio.pageId]);
  // Keep the unfolded flap fully reachable below the marked line.
  useLayoutEffect(() => {
    const root = scroller.current;
    const sheetNode = root?.querySelector<HTMLElement>('.vellum');
    const pageNode = root?.querySelector<HTMLElement>('.page');
    if (!pageNode) return;
    if (!sheetNode) {
      pageNode.style.minHeight = '';
      return;
    }
    const resize = () => {
      const top =
        sheetNode.getBoundingClientRect().top -
        pageNode.getBoundingClientRect().top;
      pageNode.style.minHeight = `${top + sheetNode.offsetHeight + 16}px`;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(sheetNode);
    return () => observer.disconnect();
  }, [flap, studio.pageId]);

  if (!notebook || !page) return null;
  const lesson = lessonOf(page);
  return (
    <div className="phone">
      <header className="phone-bar">
        <button
          aria-label="Open notebook pages"
          onClick={() => setSheet('pages')}
        >
          <Menu size={20} />
        </button>
        <h1>
          <small>{lesson ? `Page ${lesson.number}` : 'Photo'}</small>
          {page.title}
        </h1>
        <a href={parentUrl(notebook.shareCode)} aria-label="Open Parent View">
          <Users size={20} />
        </a>
      </header>

      <main className="phone-page" ref={scroller}>
        <WorkedPage
          page={page}
          content={content}
          tool={tool}
          ink={INKS[0]}
          onStroke={(surface, points) =>
            studio.stroke(surface, points, INKS[0])
          }
          onMark={lesson ? () => setFlap((open) => !open) : undefined}
          markOpen={flap}
          flap={
            flap ? (
              <VellumFlap studio={studio} onClose={() => setFlap(false)} />
            ) : null
          }
        />
      </main>

      <nav className="phone-dock" aria-label="Tools">
        <button
          aria-pressed={tool === 'pen'}
          onClick={() => setTool(tool === 'pen' ? 'hand' : 'pen')}
        >
          <Pencil size={19} />
          <span>Pen</span>
        </button>
        <button onClick={() => studio.undoInk('page')}>
          <Undo2 size={19} />
          <span>Undo</span>
        </button>
        <button
          disabled={!lesson || studio.busy}
          onClick={() => {
            setFlap(true);
            void studio.ask('hint');
          }}
        >
          <Lightbulb size={19} />
          <span>Nudge</span>
        </button>
        <button onClick={() => setSheet('trail')}>
          <ListTree size={19} />
          <span>Trail</span>
        </button>
      </nav>

      {sheet && (
        <div
          className="phone-sheet"
          role="dialog"
          aria-label={sheet === 'pages' ? 'Notebook' : 'Trail'}
        >
          <button
            className="sheet-close"
            aria-label="Close"
            onClick={() => setSheet(null)}
          >
            <X size={20} />
          </button>
          {sheet === 'pages' ? (
            <>
              <Rail
                notebook={notebook}
                pageId={studio.pageId}
                uploading={studio.uploading}
                onOpen={(target) => {
                  studio.open(target);
                  setSheet(null);
                }}
                onPhoto={(file) => void studio.photo(file)}
                onRemovePhoto={studio.removePhoto}
              />
              <AccountButton studio={studio} />
            </>
          ) : (
            <Timeline
              events={content?.events ?? []}
              bars={content?.bars ?? []}
              canAsk={lesson !== null}
              hasMark={lesson !== null && !lesson.independent}
              busy={studio.busy}
              onAsk={(move) => void studio.ask(move)}
              onAnswer={studio.answer}
              onRetry={studio.retry}
            />
          )}
        </div>
      )}
    </div>
  );
}

function DeskStudio({ studio }: { studio: StudioState }) {
  const [tool, setTool] = useState<Tool>('hand');
  const [ink, setInk] = useState<string>(INKS[0]);
  const [railOpen, setRailOpen] = useState(true);
  const lastSurface = useRef<'page' | 'thinking'>('thinking');
  const { notebook, page, content } = studio;
  useEffect(() => {
    lastSurface.current = 'thinking';
  }, [studio.pageId]);
  if (!notebook || !page) return null;
  const lesson = lessonOf(page);
  const stroke = (surface: 'page' | 'thinking', points: number[]) => {
    lastSurface.current = surface;
    studio.stroke(surface, points, ink);
  };
  return (
    <div className={`desk${railOpen ? '' : ' rail-closed'}`}>
      <header className="top">
        <button
          className="top-button"
          aria-label={
            railOpen ? 'Collapse notebook rail' : 'Open notebook rail'
          }
          aria-expanded={railOpen}
          onClick={() => setRailOpen(!railOpen)}
        >
          {railOpen ? (
            <PanelLeftClose size={18} />
          ) : (
            <PanelLeftOpen size={18} />
          )}
        </button>
        <h1>
          TutorPen <em>Studio</em>
        </h1>
        <p className="top-page">
          {lesson ? `${lesson.number} · ${lesson.title}` : page.title}
        </p>
        <span className="live-pill" title="Synced through Convex">
          <i /> Live
        </span>
        {notebook.mode === 'demo' && (
          <span className="demo-pill">Judge Demo · no sign-in needed</span>
        )}
        <a
          className="top-button"
          href={parentUrl(notebook.shareCode)}
          target="_blank"
          rel="noreferrer"
        >
          <Users size={15} /> <span>Parent View</span>
        </a>
        <AccountButton studio={studio} />
      </header>

      {railOpen && (
        <Rail
          notebook={notebook}
          pageId={studio.pageId}
          uploading={studio.uploading}
          onOpen={studio.open}
          onPhoto={(file) => void studio.photo(file)}
          onRemovePhoto={studio.removePhoto}
        />
      )}

      <main className="book-area">
        <ToolTray
          tool={tool}
          ink={ink}
          bar
          onTool={setTool}
          onInk={setInk}
          onUndo={() => studio.undoInk(lastSurface.current)}
        />
        <div className="book" data-tool={tool}>
          <WorkedPage
            page={page}
            content={content}
            tool={tool}
            ink={ink}
            onStroke={stroke}
            onMark={
              lesson && !lesson.independent
                ? () => void studio.ask('why')
                : undefined
            }
          />
          <div className="spine" aria-hidden="true" />
          <ThinkingSheet
            page={page}
            content={content}
            tool={tool}
            ink={ink}
            onStroke={stroke}
            onBars={studio.bars}
          />
        </div>
      </main>

      <aside className="side">
        <Timeline
          events={content?.events ?? []}
          bars={content?.bars ?? []}
          canAsk={lesson !== null}
          hasMark={lesson !== null && !lesson.independent}
          busy={studio.busy}
          onAsk={(move) => void studio.ask(move)}
          onAnswer={studio.answer}
          onRetry={studio.retry}
        />
      </aside>
    </div>
  );
}

export function Studio() {
  const studio = useStudio();
  const phone = usePhone();
  return (
    <>
      {studio.notice && (
        <p className="notice" role="alert">
          {studio.notice}
          <button aria-label="Dismiss" onClick={studio.dismiss}>
            <X size={16} />
          </button>
        </p>
      )}
      {!studio.notebook || !studio.page ? (
        <main className="opening" aria-busy="true">
          <p className="handwriting">Opening the notebook…</p>
        </main>
      ) : phone ? (
        <PhoneStudio studio={studio} />
      ) : (
        <DeskStudio studio={studio} />
      )}
    </>
  );
}
