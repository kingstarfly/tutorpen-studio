import { useEffect, useRef, useState } from 'react';
import { useAction, useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import type { Bar } from '../shared/barModel';
import { useAccount } from './auth';
import { demoKey as readDemoKey } from './session';
import { report, setStudioContext, traced } from './sentry';
import type { PageSummary } from './types';
import type { TutorMove } from './Timeline';

function message(error: unknown): string {
  return error instanceof ConvexError && typeof error.data === 'string'
    ? error.data
    : 'That did not save. Check the connection and try again.';
}

// All of the studio's Convex wiring: reactive queries for the notebook and
// the open page, optimistic mutations for ink and bars, the tutor action and
// the File Storage upload.
export function useStudio() {
  const account = useAccount();
  const demoKey = account.signedIn ? undefined : readDemoKey();
  const ready = !account.loading;
  const notebook = useQuery(api.studio.notebook, ready ? { demoKey } : 'skip');
  const enter = useMutation(api.studio.enter);
  const entering = useRef<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [chosen, setChosen] = useState<Id<'pages'> | null>(null);

  const identity = account.signedIn ? 'account' : 'demo';
  useEffect(() => {
    setStudioContext(identity);
    setChosen(null);
  }, [identity]);

  useEffect(() => {
    if (!ready || notebook !== null || entering.current === identity) return;
    entering.current = identity;
    enter({ demoKey }).catch((error: unknown) => {
      entering.current = null;
      report(error, 'studio.enter');
      setNotice(message(error));
    });
  }, [ready, notebook, identity, demoKey, enter]);

  const pageId =
    (chosen && notebook?.pages.some((p) => p._id === chosen) ? chosen : null) ??
    notebook?.activePageId ??
    notebook?.pages[0]?._id ??
    null;
  const page = notebook?.pages.find((p) => p._id === pageId);
  const content = useQuery(
    api.studio.page,
    pageId ? { demoKey, pageId } : 'skip',
  );

  const run = async <T>(
    name: string,
    call: () => Promise<T>,
  ): Promise<T | undefined> => {
    try {
      setNotice(null);
      return await traced(name, call);
    } catch (error) {
      report(error, name);
      setNotice(message(error));
      return undefined;
    }
  };

  const openPage = useMutation(api.studio.openPage);
  const addStroke = useMutation(api.studio.addStroke).withOptimisticUpdate(
    (store, args) => {
      const key = { demoKey: args.demoKey, pageId: args.pageId };
      const current = store.getQuery(api.studio.page, key);
      if (!current) return;
      store.setQuery(api.studio.page, key, {
        ...current,
        strokes: [
          ...current.strokes,
          {
            _id: `pending-${current.strokes.length}` as Id<'strokes'>,
            surface: args.surface,
            color: args.color,
            points: args.points,
          },
        ],
      });
    },
  );
  const undoStroke = useMutation(api.studio.undoStroke);
  const saveBars = useMutation(api.studio.saveBars).withOptimisticUpdate(
    (store, args) => {
      const key = { demoKey: args.demoKey, pageId: args.pageId };
      const current = store.getQuery(api.studio.page, key);
      if (current)
        store.setQuery(api.studio.page, key, { ...current, bars: args.bars });
    },
  );
  const submitAnswer = useMutation(api.studio.submitAnswer);
  const retry = useMutation(api.studio.retry);
  const ask = useAction(api.tutor.ask);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const addPhotoPage = useMutation(api.files.addPhotoPage);
  const removePhotoPage = useMutation(api.files.removePhotoPage);

  return {
    account,
    notebook,
    page,
    pageId,
    content,
    notice,
    busy,
    uploading,
    dismiss: () => setNotice(null),
    open: (target: PageSummary) => {
      setChosen(target._id);
      void run('studio.openPage', () =>
        openPage({ demoKey, pageId: target._id }),
      );
    },
    stroke: (surface: 'page' | 'thinking', points: number[], color: string) => {
      if (pageId) {
        void run('studio.addStroke', () =>
          addStroke({ demoKey, pageId, surface, color, points }),
        );
      }
    },
    undoInk: (surface?: 'page' | 'thinking') => {
      if (pageId)
        void run('studio.undoStroke', () =>
          undoStroke({ demoKey, pageId, surface }),
        );
    },
    bars: (bars: Bar[], move?: string, merge?: boolean) => {
      if (pageId) {
        void run('studio.saveBars', () =>
          saveBars({ demoKey, pageId, bars, move, merge }),
        );
      }
    },
    ask: async (move: TutorMove) => {
      if (!pageId || busy) return;
      setBusy(true);
      await run('tutor.ask', () => ask({ demoKey, pageId, move }));
      setBusy(false);
    },
    answer: (answer: string) => {
      if (pageId)
        void run('studio.submitAnswer', () =>
          submitAnswer({ demoKey, pageId, answer }),
        );
    },
    retry: () => {
      if (pageId) void run('studio.retry', () => retry({ demoKey, pageId }));
    },
    photo: async (file: File) => {
      if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) {
        setNotice('Choose a photo under 8 MB.');
        return;
      }
      setUploading(true);
      await run('files.upload', async () => {
        const url = await generateUploadUrl({ demoKey });
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        if (!response.ok) throw new Error(`upload failed: ${response.status}`);
        const { storageId } = (await response.json()) as {
          storageId: Id<'_storage'>;
        };
        const title = file.name.replace(/\.[^.]+$/, '').slice(0, 40);
        setChosen(await addPhotoPage({ demoKey, storageId, title }));
      });
      setUploading(false);
    },
    removePhoto: (target: PageSummary) => {
      void run('files.remove', () =>
        removePhotoPage({ demoKey, pageId: target._id }),
      );
    },
  };
}

export type Studio = ReturnType<typeof useStudio>;
