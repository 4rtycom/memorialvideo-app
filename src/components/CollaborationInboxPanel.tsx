'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import type { LaunchLanguage } from '@memorialvideo/contracts';
import { Button } from '@/components/ui';
import { creatorT, type CreatorUiKey } from '@/lib/creator-ui-messages';

type InboxItem = {
  kind: string;
  id: string;
  subjectType: string;
  subjectId: string;
  labelKey: string;
  detail?: string;
};

type Overview = {
  inbox: InboxItem[];
  summary: {
    openCommentCount: number;
    openConflictCount: number;
    familyDisagreementCount: number;
    unreviewedDuplicateCount: number;
    openTaskCount: number;
    labelledSummaryKey: string;
    generativeUnavailable: true;
  };
  placementSuggestions: Array<{ id: string; assetId: string; status: string }>;
  placementPatchStates: Array<{
    suggestionId: string;
    status: string;
    applyStatus: 'none' | 'applied' | 'reverted';
  }>;
  activeFinalApproval: { outcome: string } | null;
  decisions: Array<{ id: string; kind: string; outcome: string }>;
  note: string;
  changeTimeline: false;
};

const LABEL_KEYS: Record<string, CreatorUiKey> = {
  'collab.inbox.placementSuggestion': 'creator.collab.label.placementSuggestion',
  'collab.inbox.openComment': 'creator.collab.label.openComment',
  'collab.inbox.openConflict': 'creator.collab.label.openConflict',
  'collab.inbox.familyDisagreement': 'creator.collab.label.familyDisagreement',
  'collab.inbox.unreviewedDuplicate': 'creator.collab.label.unreviewedDuplicate',
  'collab.summary.openWork': 'creator.collab.summary.openWork',
  'collab.summary.clear': 'creator.collab.summary.clear',
  'collab.decision.approve': 'creator.collab.decision.approve',
  'collab.decision.request_changes': 'creator.collab.decision.request_changes',
  'collab.decision.defer': 'creator.collab.decision.defer',
  'collab.decision.confirm': 'creator.collab.decision.confirm',
  'collab.decision.dismiss': 'creator.collab.decision.dismiss',
};
const KIND_KEYS: Record<string, CreatorUiKey> = {
  placement: 'creator.collab.kind.placement',
  final_approval: 'creator.collab.kind.final_approval',
};

export function CollaborationInboxPanel({ locale = 'en' }: { locale?: LaunchLanguage }) {
  const t = (key: CreatorUiKey) => creatorT(locale, key);
  const label = (key: string) => (LABEL_KEYS[key] ? t(LABEL_KEYS[key]!) : key);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [placementState, setPlacementState] = useState<
    Record<string, 'idle' | 'previewed' | 'applied' | 'reverted' | 'failed'>
  >({});
  const [placementPreview, setPlacementPreview] = useState<
    Record<string, { beforeDurationFrames: number; afterDurationFrames: number }>
  >({});

  const load = useCallback(() => {
    setState('loading');
    void fetch('/api/collaboration/inbox')
      .then(async (response) => {
        if (!response.ok) {
          setState('failed');
          setError(t('creator.collab.err.load'));
          return;
        }
        const body = (await response.json()) as Overview;
        setOverview(body);
        setState('ready');
        setError(null);
      })
      .catch(() => {
        setState('failed');
        setError(t('creator.collab.err.load'));
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function runPlacement(suggestionId: string, action: 'preview' | 'apply' | 'revert') {
    setError(null);
    startTransition(async () => {
      const response = await fetch('/api/collaboration/placement', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ suggestionId, action }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        beforeDurationFrames?: number;
        afterDurationFrames?: number;
        overview?: Overview;
      };
      if (!response.ok) {
        setError(
          body.error === 'needs_timeline'
            ? t('creator.common.needsFilm')
            : body.error === 'already_in_timeline'
              ? t('creator.collab.err.already')
              : t('creator.common.failed'),
        );
        setPlacementState((prev) => ({ ...prev, [suggestionId]: 'failed' }));
        return;
      }
      if (action === 'preview' && typeof body.beforeDurationFrames === 'number') {
        setPlacementPreview((prev) => ({
          ...prev,
          [suggestionId]: {
            beforeDurationFrames: body.beforeDurationFrames ?? 0,
            afterDurationFrames: body.afterDurationFrames ?? 0,
          },
        }));
        setPlacementState((prev) => ({ ...prev, [suggestionId]: 'previewed' }));
        setStatus(t('creator.collab.done.preview'));
      } else if (action === 'apply') {
        setPlacementState((prev) => ({ ...prev, [suggestionId]: 'applied' }));
        setStatus(t('creator.collab.done.apply'));
        if (body.overview) {
          setOverview(body.overview);
        } else {
          load();
        }
      } else if (action === 'revert') {
        setPlacementState((prev) => ({ ...prev, [suggestionId]: 'reverted' }));
        setStatus(t('creator.collab.done.revert'));
        if (body.overview) {
          setOverview(body.overview);
        } else {
          load();
        }
      }
    });
  }

  function dismissPlacement(suggestionId: string) {
    setError(null);
    startTransition(async () => {
      const response = await fetch('/api/collaboration/decisions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'placement',
          outcome: 'dismiss',
          subjectType: 'placement_suggestion',
          subjectId: suggestionId,
          summaryKey: 'collab.decision.dismiss',
        }),
      });
      if (!response.ok) {
        setError(t('creator.common.failed'));
        return;
      }
      const body = (await response.json()) as { overview?: Overview };
      setStatus(t('creator.collab.done.dismiss'));
      if (body.overview) {
        setOverview(body.overview);
      } else {
        load();
      }
    });
  }

  function recordFinal(outcome: 'approve' | 'request_changes' | 'defer') {
    setError(null);
    startTransition(async () => {
      const response = await fetch('/api/collaboration/decisions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'approval',
          outcome,
          subjectType: 'final_film',
          subjectId: 'film',
          summaryKey: `collab.decision.${outcome}`,
        }),
      });
      if (!response.ok) {
        setError(t('creator.common.failed'));
        return;
      }
      const body = (await response.json()) as { overview?: Overview };
      setStatus(t('creator.common.saved'));
      if (body.overview) {
        setOverview(body.overview);
      } else {
        load();
      }
    });
  }

  return (
    <section className="panel-card mt-8" data-testid="collaboration-inbox">
      <h3 className="panel-title">{t('creator.collab.title')}</h3>
      <p className="panel-lede">{t('creator.collab.lede')}</p>

      {state === 'loading' ? (
        <p className="text-[14px] text-[color:var(--muted)]">{t('creator.common.loading')}</p>
      ) : null}
      {state === 'failed' ? (
        <div className="mb-4">
          <p className="text-[14px] text-[color:var(--accent)]" role="alert">
            {error}
          </p>
          <Button variant="secondary" onClick={load}>
            {t('creator.common.retry')}
          </Button>
        </div>
      ) : null}

      {overview ? (
        <>
          <p className="text-[14px] mb-3" data-testid="collaboration-summary">
            {label(overview.summary.labelledSummaryKey)}
            {overview.summary.openTaskCount > 0
              ? ` · ${t('creator.collab.openTasks').replace('{count}', String(overview.summary.openTaskCount))}`
              : ''}
          </p>

          {overview.inbox.length === 0 ? (
            <p className="text-[14px] text-[color:var(--muted)] mb-4">
              {t('creator.collab.empty')}
            </p>
          ) : (
            <ul
              className="list-none p-0 m-0 mb-5 grid gap-4"
              data-testid="collaboration-inbox-list"
            >
              {overview.inbox.map((item) => (
                <li key={item.id} className="border-t border-[color:var(--line)] pt-3">
                  <p className="text-[14px] m-0 mb-2">
                    {label(item.labelKey)}
                    {item.detail ? ` · ${item.detail}` : ''}
                  </p>
                  {item.kind === 'placement_suggestion' ? (
                    <div
                      className="flex flex-wrap gap-2 items-center"
                      data-testid={`collab-placement-${item.subjectId}`}
                    >
                      <Button
                        variant="secondary"
                        disabled={pending}
                        data-testid={`collab-placement-preview-${item.subjectId}`}
                        onClick={() => runPlacement(item.subjectId, 'preview')}
                      >
                        {t('creator.collab.preview')}
                      </Button>
                      <Button
                        disabled={
                          pending ||
                          (placementState[item.subjectId] !== 'previewed' &&
                            placementState[item.subjectId] !== 'applied' &&
                            placementState[item.subjectId] !== 'reverted')
                        }
                        data-testid={`collab-placement-apply-${item.subjectId}`}
                        onClick={() => runPlacement(item.subjectId, 'apply')}
                      >
                        {t('creator.collab.apply')}
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={pending || placementState[item.subjectId] !== 'applied'}
                        data-testid={`collab-placement-revert-${item.subjectId}`}
                        onClick={() => runPlacement(item.subjectId, 'revert')}
                      >
                        {t('creator.collab.revert')}
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={pending}
                        data-testid={`collab-placement-dismiss-${item.subjectId}`}
                        onClick={() => dismissPlacement(item.subjectId)}
                      >
                        {t('creator.collab.dismiss')}
                      </Button>
                      {placementPreview[item.subjectId] ? (
                        <span
                          className="text-[12px] text-[color:var(--muted)]"
                          data-testid={`collab-placement-preview-meta-${item.subjectId}`}
                        >
                          {t('creator.collab.previewMeta')
                            .replace('{before}', seconds(placementPreview[item.subjectId]?.beforeDurationFrames))
                            .replace('{after}', seconds(placementPreview[item.subjectId]?.afterDurationFrames))}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {(overview.placementPatchStates ?? []).some((item) => item.applyStatus === 'applied') ? (
            <div className="mb-5" data-testid="collaboration-placement-applied">
              <h4 className="serif text-[20px] m-0 mb-2">{t('creator.collab.applied.title')}</h4>
              <ul className="list-none p-0 m-0 grid gap-2">
                {overview.placementPatchStates
                  .filter((item) => item.applyStatus === 'applied')
                  .map((item) => (
                    <li key={item.suggestionId} className="flex gap-2 items-center">
                      <span className="text-[14px] text-[color:var(--muted)]">
                        {t('creator.collab.applied.item')}
                      </span>
                      <Button
                        variant="ghost"
                        disabled={pending}
                        onClick={() => runPlacement(item.suggestionId, 'revert')}
                      >
                        {t('creator.collab.revert')}
                      </Button>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}

          <div className="mb-4">
            <h4 className="serif text-[20px] m-0 mb-2">{t('creator.collab.final.title')}</h4>
            <p className="text-[14px] text-[color:var(--muted)] mb-3" data-testid="collaboration-approval-state">
              {overview.activeFinalApproval
                ? label(`collab.decision.${overview.activeFinalApproval.outcome}`)
                : t('creator.collab.final.none')}
            </p>
            <div className="flex flex-wrap gap-2">
              {(['approve', 'request_changes', 'defer'] as const).map((outcome) => (
                <Button
                  key={outcome}
                  variant={outcome === 'approve' ? 'primary' : 'secondary'}
                  disabled={pending}
                  data-testid={`collab-final-${outcome}`}
                  onClick={() => recordFinal(outcome)}
                >
                  {label(`collab.decision.${outcome}`)}
                </Button>
              ))}
            </div>
          </div>

          {overview.decisions.length > 0 ? (
            <ul
              className="list-none p-0 m-0 text-[14px] text-[color:var(--muted)] grid gap-1"
              data-testid="collaboration-history"
            >
              {overview.decisions.slice(0, 8).map((decision) => (
                <li key={decision.id}>
                  {label(`collab.decision.${decision.outcome}`)} ·{' '}
                  {KIND_KEYS[decision.kind] ? t(KIND_KEYS[decision.kind]!) : decision.kind}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}

      {error && state === 'ready' ? (
        <p className="text-[14px] text-[color:var(--accent)] mt-3" role="alert">
          {error}
        </p>
      ) : null}
      {status ? <p className="text-[14px] text-[color:var(--muted)] mt-3">{status}</p> : null}
    </section>
  );
}

function seconds(frames: number | undefined): string {
  if (typeof frames !== 'number') return '';
  const total = Math.round(frames / 30);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
