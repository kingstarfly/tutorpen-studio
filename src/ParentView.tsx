import { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import { useAccount } from './auth';
import { ThinkingSheet, WorkedPage, lessonOf } from './Pages';
import { Timeline } from './Timeline';
import { report, setStudioContext } from './sentry';
import { INKS } from './types';

// The Parent View: a read-only, reactive mirror of the pupil's spread and
// evidence trail. It is one Convex subscription; nothing here polls.
export function ParentView({ shareCode }: { shareCode: string }) {
  const [pinned, setPinned] = useState<Id<'pages'> | null>(null);
  const view = useQuery(api.parent.view, {
    shareCode,
    pageId: pinned ?? undefined,
  });
  const account = useAccount();
  const follow = useMutation(api.parent.follow);
  const following = useQuery(
    api.parent.following,
    account.signedIn ? {} : 'skip',
  );
  useEffect(() => setStudioContext('parent'), []);

  if (view === undefined) {
    return (
      <main className="opening" aria-busy="true">
        <p className="handwriting">Opening the notebook…</p>
      </main>
    );
  }
  if (view === null) {
    return (
      <main className="opening">
        <h1 className="paper-heading">This notebook link has closed.</h1>
        <p>Ask for a fresh Parent View link from the studio.</p>
        <a href="/">Open the studio</a>
      </main>
    );
  }
  const shownId = view.page?.pageId ?? null;
  const page = view.pages.find((p) => p._id === shownId);
  const lesson = lessonOf(page);
  const kept = following?.some((n) => n.shareCode === shareCode);
  return (
    <div className="parent">
      <header className="top">
        <h1>
          TutorPen <em>Studio</em>
        </h1>
        <p className="top-page">
          {view.learnerName}’s maths book · Parent View
        </p>
        <span className="live-pill">
          <i /> Live
        </span>
        {account.configured &&
          (account.signedIn ? (
            <button
              className="top-button"
              disabled={kept}
              onClick={() =>
                void follow({ shareCode }).catch((error: unknown) =>
                  report(error, 'parent.follow'),
                )
              }
            >
              {kept ? 'Kept on your account' : 'Keep on my account'}
            </button>
          ) : (
            <button className="top-button" onClick={account.signIn}>
              Sign in to keep this notebook
            </button>
          ))}
      </header>

      <section className="parent-summary" aria-label="Summary">
        <p>
          <strong>{view.independent}</strong> solved with no help
        </p>
        <p>
          <strong>{view.helped}</strong> tutor nudges used
        </p>
        <nav aria-label="Pages">
          {view.pages.map((p) => (
            <button
              key={p._id}
              aria-current={p._id === shownId ? 'page' : undefined}
              onClick={() =>
                setPinned(p._id === view.livePageId ? null : p._id)
              }
            >
              {lessonOf(p)?.number ?? '📷'} {p.title}
              {p._id === view.livePageId && <i className="now">now</i>}
            </button>
          ))}
        </nav>
      </section>

      {page && view.page ? (
        <main className="parent-main">
          <div className="book is-readonly">
            <WorkedPage
              page={page}
              content={view.page}
              tool="hand"
              ink={INKS[0]}
            />
            <div className="spine" aria-hidden="true" />
            <ThinkingSheet
              page={page}
              content={view.page}
              tool="hand"
              ink={INKS[0]}
            />
          </div>
          <aside className="side">
            <Timeline
              events={view.page.events}
              bars={view.page.bars}
              canAsk={false}
              hasMark={lesson !== null && !lesson.independent}
            />
          </aside>
        </main>
      ) : (
        <main className="opening">
          <p>No page is open yet.</p>
        </main>
      )}
    </div>
  );
}
