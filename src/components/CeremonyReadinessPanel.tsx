'use client';

import { useEffect, useState } from 'react';
import type { LaunchLanguage } from '@memorialvideo/contracts';
import { t, type CommonKey } from '@memorialvideo/i18n/client';
import { Button, ErrorState } from '@/components/ui';
import { creatorT } from '@/lib/creator-ui-messages';

type Finding = {
  id: string;
  code: string;
  severity: string;
  status: string;
  labelKey: string;
  detail?: string | null;
  evidenceState?: string;
  checkState?: 'checked' | 'not_checked';
};

function safeT(locale: LaunchLanguage, key: string, fallback: string): string {
  try {
    return t(locale, key as CommonKey);
  } catch {
    return fallback;
  }
}

export function CeremonyReadinessPanel({ locale = 'en' }: { locale?: LaunchLanguage }) {
  const [blocking, setBlocking] = useState<number | null>(null);
  const [warnings, setWarnings] = useState(0);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [packAllowed, setPackAllowed] = useState<boolean | null>(null);
  const [allChecksComplete, setAllChecksComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setError(null);
    setBlocking(null);
    void fetch('/api/ceremony-readiness')
      .then(async (r) => {
        const body = (await r.json()) as {
          blocking?: number;
          warnings?: number;
          findings?: Finding[];
          packAllowed?: boolean;
          checkedCount?: number;
          notCheckedCount?: number;
          allChecksComplete?: boolean;
          error?: string;
        };
        if (!r.ok) {
          setError(body.error ?? 'unavailable');
          return;
        }
        setBlocking(body.blocking ?? 0);
        setWarnings(body.warnings ?? 0);
        setFindings(body.findings ?? []);
        setPackAllowed(Boolean(body.packAllowed));
        setAllChecksComplete(Boolean(body.allChecksComplete));
      })
      .catch(() => setError('unavailable'));
  }, [tick]);

  const checkedFindings = findings.filter((f) => f.checkState === 'checked');
  const notCheckedFindings = findings.filter((f) => f.checkState === 'not_checked');
  const open = checkedFindings.filter((f) => f.status === 'open' || !f.status);
  const done = checkedFindings.filter((f) => f.status && f.status !== 'open');
  const label = (f: Finding) => safeT(locale, f.labelKey, f.code.replace(/_/g, ' '));
  const severity = (f: Finding) => safeT(locale, `readiness.severity.${f.severity}`, f.severity);
  const todo = (blocking ?? 0) + warnings;

  return (
    <section className="panel-card mb-5 ceremony-readiness-panel">
      <h3 className="panel-title">{t(locale, 'readiness.title')}</h3>
      <p className="panel-lede">{t(locale, 'readiness.body')}</p>
      {error ? (
        <ErrorState
          title={error === 'unavailable' ? t(locale, 'readiness.failed') : error}
          body={creatorT(locale, 'creator.common.workSafe')}
          action={
            <Button variant="secondary" onClick={() => setTick((n) => n + 1)}>
              {t(locale, 'readiness.retry')}
            </Button>
          }
        />
      ) : blocking === null ? (
        <p className="text-[14px] text-[color:var(--muted)] m-0">{t(locale, 'readiness.loading')}</p>
      ) : (
        <>
          <div className={`readiness-summary ${todo > 0 ? 'has-todo' : 'is-clear'}`} data-testid="readiness-summary">
            <strong>
              {todo === 0
                ? creatorT(locale, 'creator.readiness.allDone')
                : todo === 1
                  ? creatorT(locale, 'creator.readiness.todoOne')
                  : creatorT(locale, 'creator.readiness.todo').replace('{count}', String(todo))}
            </strong>
            <span>
              {packAllowed === false
                ? t(locale, 'readiness.packBlocked')
                : packAllowed
                  ? t(locale, 'readiness.packClear')
                  : allChecksComplete
                    ? t(locale, 'readiness.complete')
                    : t(locale, 'readiness.incomplete')}
            </span>
          </div>
          {checkedFindings.length > 0 ? (
            <ul className="readiness-list" data-testid="readiness-checked">
              {[...open, ...done].slice(0, 12).map((f) => (
                <li key={f.id} className={`readiness-row sev-${f.severity} ${f.status && f.status !== 'open' ? 'is-done' : ''}`}>
                  <span className="readiness-dot" aria-hidden="true" />
                  <span className="readiness-label">{label(f)}</span>
                  <span className="readiness-tag">
                    {f.status && f.status !== 'open'
                      ? safeT(locale, `readiness.status.${f.status}`, f.status)
                      : severity(f)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {notCheckedFindings.length > 0 ? (
            <details className="readiness-later">
              <summary>
                {t(locale, 'readiness.notCheckedHeading')} ({notCheckedFindings.length})
              </summary>
              <ul className="readiness-list is-muted" data-testid="readiness-not-checked">
                {notCheckedFindings.slice(0, 8).map((f) => (
                  <li key={f.id} className="readiness-row">
                    <span className="readiness-dot" aria-hidden="true" />
                    <span className="readiness-label">{label(f)}</span>
                    <span className="readiness-tag">{t(locale, 'readiness.evidence.notChecked')}</span>
                  </li>
                ))}
              </ul>
              <p className="readiness-honesty" data-testid="readiness-honesty">
                {t(locale, 'readiness.honesty')}
              </p>
            </details>
          ) : (
            <p className="readiness-honesty" data-testid="readiness-honesty">
              {t(locale, 'readiness.honesty')}
            </p>
          )}
        </>
      )}
    </section>
  );
}
