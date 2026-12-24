import { useMemo, useRef } from 'react';
import { useQuery } from 'convex/react';
import { api } from '../convex/_generated/api';
import { Camera, ExternalLink, Trash2 } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { lessonOf } from './Pages';
import type { Notebook, PageSummary } from './types';

export function parentUrl(shareCode: string): string {
  return `${window.location.origin}/parent/${shareCode}`;
}

function Qr({ value }: { value: string }) {
  const path = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const size = qr.getModuleCount();
    let d = '';
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (qr.isDark(row, col)) d += `M${col} ${row}h1v1h-1z`;
      }
    }
    return { d, size };
  }, [value]);
  return (
    <svg
      className="qr"
      viewBox={`-2 -2 ${path.size + 4} ${path.size + 4}`}
      role="img"
      aria-label="QR code for the Parent View"
    >
      <path d={path.d} />
    </svg>
  );
}

function PageButton({
  page,
  number,
  current,
  onOpen,
}: {
  page: PageSummary;
  number: string;
  current: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      className={`rail-page status-${page.status}`}
      aria-current={current ? 'page' : undefined}
      onClick={onOpen}
    >
      {page.photoUrl ? (
        <img src={page.photoUrl} alt="" />
      ) : (
        <span className="page-number">{number}</span>
      )}
      <span className="page-title">
        {page.title}
        <small>
          {page.status === 'solved'
            ? 'solved'
            : page.status === 'tried'
              ? 'tried, not there yet'
              : lessonOf(page)?.independent
                ? 'your turn'
                : page.kind === 'photo'
                  ? 'photo'
                  : 'worked page'}
        </small>
      </span>
    </button>
  );
}

// Left rail: the notebook, its unit, the photo queue (Convex File Storage)
// and the live Parent View link.
export function Rail({
  notebook,
  pageId,
  onOpen,
  onPhoto,
  onRemovePhoto,
  uploading,
}: {
  notebook: Notebook;
  pageId: string | null;
  onOpen: (page: PageSummary) => void;
  onPhoto: (file: File) => void;
  onRemovePhoto: (page: PageSummary) => void;
  uploading: boolean;
}) {
  const file = useRef<HTMLInputElement>(null);
  const lessonPages = notebook.pages.filter((p) => p.kind === 'lesson');
  const photos = notebook.pages.filter((p) => p.kind === 'photo');
  const link = parentUrl(notebook.shareCode);
  const kept = useQuery(api.parent.following) ?? [];
  return (
    <nav className="rail" aria-label="Notebook">
      <header>
        <p className="eyebrow">NOTEBOOK</p>
        <h2 className="handwriting">{notebook.learnerName}’s maths book</h2>
      </header>

      <section>
        <h3>{lessonOf(lessonPages[0])?.unit ?? 'Pages'}</h3>
        {lessonPages.map((page) => (
          <PageButton
            key={page._id}
            page={page}
            number={lessonOf(page)?.number ?? ''}
            current={page._id === pageId}
            onOpen={() => onOpen(page)}
          />
        ))}
      </section>

      <section>
        <h3>Photo queue</h3>
        {photos.map((page) => (
          <div className="photo-row" key={page._id}>
            <PageButton
              page={page}
              number=""
              current={page._id === pageId}
              onOpen={() => onOpen(page)}
            />
            <button
              className="icon-button"
              aria-label={`Remove photo ${page.title}`}
              onClick={() => onRemovePhoto(page)}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          data-testid="photo-input"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) onPhoto(picked);
            event.target.value = '';
          }}
        />
        <button
          className="rail-action"
          disabled={uploading}
          onClick={() => file.current?.click()}
        >
          <Camera size={16} />{' '}
          {uploading ? 'Uploading…' : 'Add a worksheet photo'}
        </button>
      </section>

      <section className="parent-card">
        <h3>Parent View · live</h3>
        <Qr value={link} />
        <p>
          Scan on a phone, or open it beside this window. Every stroke, bar move
          and hint shows up there as it happens.
        </p>
        <a className="rail-action" href={link} target="_blank" rel="noreferrer">
          <ExternalLink size={16} /> Open Parent View
        </a>
      </section>

      {kept.length > 0 && (
        <section>
          <h3>Notebooks you keep</h3>
          {kept.map((n) => (
            <a
              key={n.shareCode}
              className="rail-action"
              href={parentUrl(n.shareCode)}
            >
              <ExternalLink size={16} /> {n.learnerName}’s notebook
            </a>
          ))}
        </section>
      )}
    </nav>
  );
}
