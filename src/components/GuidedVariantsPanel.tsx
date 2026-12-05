'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { LaunchLanguage } from '@memorialvideo/contracts';
import { creatorT, type CreatorUiKey } from '@/lib/creator-ui-messages';

type Overview = {
  hasTimeline: boolean;
  currentAspect: string | null;
  width: number | null;
  height: number | null;
  pending: boolean;
  pendingKind: string | null;
  pendingAspect: string | null;
  kinds: string[];
  aspects: string[];
  faceAwareReframe: { available: false; note: string };
  note: string;
};

const KINDS = ['full', 'ceremony_short', 'vertical', 'square', 'silent_captioned', 'social_short'] as const;
const SHAPE_KEY: Record<string, CreatorUiKey> = {
  '16:9': 'creator.studio.shape.wide',
  '9:16': 'creator.studio.shape.tall',
  '1:1': 'creator.studio.shape.square',
};

export function GuidedVariantsPanel({ locale = 'en' }: { locale?: LaunchLanguage }) {
  const t = (key: CreatorUiKey) => creatorT(locale, key);
  const kindLabel = (kind: string) =>
    (KINDS as readonly string[]).includes(kind) ? t(`creator.variants.kind.${kind}` as CreatorUiKey) : kind;
  const shapeLabel = (shape: string) => (SHAPE_KEY[shape] ? `${t(SHAPE_KEY[shape]!)} ${shape}` : shape);
  const router = useRouter();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState('vertical');
  const [aspect, setAspect] = useState('9:16');

  function reload() {
    void fetch('/api/output-variants')
      .then(async (r) => {
        if (!r.ok) {
          setError(t('creator.variants.err.load'));
          return;
        }
        setOverview((await r.json()) as Overview);
        setError(null);
      })
      .catch(() => setError(t('creator.variants.err.load')));
  }

  useEffect(() => {
    reload();
  }, []);

  function onKindChange(next: string) {
    setKind(next);
    setAspect(next === 'vertical' ? '9:16' : next === 'square' ? '1:1' : '16:9');
  }

  function run(action: 'propose' | 'preview' | 'apply' | 'revert', extra: Record<string, unknown> = {}) {
    setError(null);
    setStatus(null);
    startTransition(async () => {
      const response = await fetch('/api/output-variants', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string; afterAspect?: string };
      if (!response.ok) {
        setError(
          t(
            body.error === 'needs_timeline'
              ? 'creator.common.needsFilm'
              : body.error === 'needs_propose'
                ? 'creator.variants.err.needsPropose'
                : body.error === 'stale_base'
                  ? 'creator.variants.err.stale'
                  : body.error === 'nothing_to_revert'
                    ? 'creator.variants.err.nothingToRevert'
                    : 'creator.common.failed',
          ),
        );
        reload();
        return;
      }
      const done = t(`creator.variants.done.${action}` as CreatorUiKey);
      setStatus(body.afterAspect ? `${done} · ${shapeLabel(body.afterAspect)}` : done);
      reload();
      router.refresh();
    });
  }

  const aspects = overview?.aspects ?? ['16:9', '9:16', '1:1'];

  return (
    <section className="panel-card mt-6" data-testid="guided-variants-panel">
      <h2 className="panel-title">{t('creator.variants.title')}</h2>
      <p className="panel-lede">{t('creator.variants.lede')}</p>

      <div className="variants-grid">
        <label className="studio-field">
          <span className="studio-label">{t('creator.variants.kind')}</span>
          <select
            id="guided-variant-kind"
            className="field"
            value={kind}
            disabled={pending}
            onChange={(e) => onKindChange(e.target.value)}
          >
            {(overview?.kinds ?? [...KINDS]).map((item) => (
              <option key={item} value={item}>
                {kindLabel(item)}
              </option>
            ))}
          </select>
        </label>
        <div className="studio-field">
          <span className="studio-label">{t('creator.variants.shape')}</span>
          <div className="seg" role="radiogroup" aria-label={t('creator.variants.shape')}>
            {aspects.map((item) => (
              <button
                key={item}
                type="button"
                role="radio"
                aria-checked={aspect === item}
                aria-pressed={aspect === item}
                disabled={pending}
                onClick={() => setAspect(item)}
              >
                {SHAPE_KEY[item] ? t(SHAPE_KEY[item]!) : item}
                <span className="seg-hint">{item}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="album-actions">
        <button type="button" className="album-primary" disabled={pending} onClick={() => run('propose', { kind, aspect })}>
          {t('creator.variants.propose')}
        </button>
        <button
          type="button"
          className="album-secondary"
          disabled={pending || !overview?.pending}
          onClick={() => run('preview')}
        >
          {t('creator.variants.preview')}
        </button>
        <button
          type="button"
          className="album-secondary"
          disabled={pending || !overview?.pending}
          onClick={() => run('apply')}
        >
          {t('creator.variants.apply')}
        </button>
        <button type="button" className="album-secondary" disabled={pending} onClick={() => run('revert')}>
          ↶ {t('creator.variants.revert')}
        </button>
      </div>

      {overview ? (
        <p className="panel-meta">
          {overview.pending
            ? t('creator.variants.status.pending')
                .replace('{kind}', kindLabel(overview.pendingKind ?? ''))
                .replace('{shape}', shapeLabel(overview.pendingAspect ?? ''))
            : overview.currentAspect
              ? t('creator.variants.status.live').replace('{shape}', shapeLabel(overview.currentAspect))
              : t('creator.variants.status.none')}
        </p>
      ) : null}
      {status ? (
        <p className="studio-status" role="status">
          {status}
        </p>
      ) : null}
      {error ? (
        <p className="studio-error" role="alert">
          {error}{' '}
          <button type="button" className="link-button" onClick={reload}>
            {t('creator.common.retry')}
          </button>
        </p>
      ) : null}
    </section>
  );
}
