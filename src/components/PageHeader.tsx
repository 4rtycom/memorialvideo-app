import Image from 'next/image';
import type { ReactNode } from 'react';

/**
 * The page header in the language of the music page: a cover made from the family's own
 * photographs, a large title, "for {name}", one quiet line of facts, then actions.
 */
export function PageHeader({
  title,
  subtitle,
  meta,
  note,
  photos = [],
  initial,
  tone = 'light',
  actions,
  children,
  testId,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  note?: ReactNode;
  photos?: readonly string[];
  /** Shown on the cover when there are no photographs yet. */
  initial?: string;
  tone?: 'light' | 'dark';
  actions?: ReactNode;
  children?: ReactNode;
  testId?: string;
}) {
  const shown = photos.slice(0, 4);
  const coverClass =
    shown.length >= 4 ? 'page-cover page-cover-4' : shown.length >= 2 ? 'page-cover page-cover-2' : 'page-cover';
  return (
    <header className={`page-head page-head-${tone}`} data-testid={testId}>
      <div className={coverClass} aria-hidden="true">
        {shown.length === 0 ? (
          <span className="page-cover-empty">{initial ?? '✦'}</span>
        ) : (
          (shown.length === 3 ? shown.slice(0, 1) : shown).map((src) => (
            <span key={src} className="page-cover-cell">
              <Image src={src} alt="" fill sizes="88px" className="object-cover" />
            </span>
          ))
        )}
      </div>
      <div className="page-head-text">
        <h1 className="page-title">{title}</h1>
        {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
        {meta ? <p className="page-meta">{meta}</p> : null}
        {note ? <p className="page-note">{note}</p> : null}
        {actions ? <div className="album-actions">{actions}</div> : null}
        {children}
      </div>
    </header>
  );
}
