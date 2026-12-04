'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import type { LaunchLanguage, TimelineContract } from '@memorialvideo/contracts';
import type { AutosaveUiState } from '@memorialvideo/domain/client';
import { creatorT, type CreatorUiKey } from '@/lib/creator-ui-messages';
import { autosaveLabel, patchTimeline } from '@/lib/timeline-patch';

type ImageScene = Extract<TimelineContract['scenes'][number], { type: 'image' }>;

const SHAPES = [
  { value: '16:9', key: 'creator.studio.shape.wide' },
  { value: '9:16', key: 'creator.studio.shape.tall' },
  { value: '1:1', key: 'creator.studio.shape.square' },
] as const;

const TRANSITIONS = [
  { value: 'fade', key: 'creator.studio.transition.fade' },
  { value: 'dissolve', key: 'creator.studio.transition.dissolve' },
  { value: 'none', key: 'creator.studio.transition.none' },
] as const;

function Segmented<T extends string>({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string; hint?: string }>;
  value: T | null;
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          disabled={disabled || value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.hint ? <span className="seg-hint">{option.hint}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function StudioEditor({
  timeline,
  timelineVersion,
  updatedAt,
  canUndo = false,
  locale = 'en',
  followsSongs = false,
}: {
  timeline: TimelineContract;
  timelineVersion: number;
  updatedAt: string;
  canUndo?: boolean;
  locale?: LaunchLanguage;
  followsSongs?: boolean;
}) {
  const t = (key: CreatorUiKey) => creatorT(locale, key);
  const router = useRouter();
  const imageScenes = useMemo(
    () => timeline.scenes.filter((s): s is ImageScene => s.type === 'image'),
    [timeline],
  );
  const [selectedId, setSelectedId] = useState(imageScenes[0]?.id ?? '');
  const [version, setVersion] = useState(timelineVersion);
  const [clientUpdatedAt, setClientUpdatedAt] = useState(updatedAt);
  const [undoAvailable, setUndoAvailable] = useState(canUndo);
  const [pending, startTransition] = useTransition();
  const [saveUi, setSaveUi] = useState<AutosaveUiState>('local');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selected = imageScenes.find((s) => s.id === selectedId) ?? imageScenes[0];
  const aspect =
    timeline.width === 1080 && timeline.height === 1920
      ? '9:16'
      : timeline.width === 1080 && timeline.height === 1080
        ? '1:1'
        : '16:9';
  const locked = pending || saveUi === 'conflict';

  function runPatch(body: Record<string, unknown>, okKey: CreatorUiKey) {
    setError(null);
    setStatus(null);
    setSaveUi('saving');
    startTransition(async () => {
      const result = await patchTimeline({ ...body, expectedVersion: version, clientUpdatedAt });
      setSaveUi(result.ui);
      if (!result.ok) {
        setError(t(result.ui === 'conflict' ? 'creator.studio.conflict' : 'creator.studio.saveFailed'));
        return;
      }
      setVersion(result.timelineVersion);
      setClientUpdatedAt(result.updatedAt);
      setUndoAvailable(Boolean(result.canUndo));
      setStatus(t(okKey));
      router.refresh();
    });
  }

  if (!selected) {
    return (
      <div className="studio-empty">
        <p>{t('creator.studio.empty')}</p>
      </div>
    );
  }

  const sceneIndex = timeline.scenes.findIndex((s) => s.id === selected.id);
  const photoNumber = imageScenes.indexOf(selected) + 1;
  const seconds = (selected.durationFrames / timeline.fps).toLocaleString(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <section className="studio" data-testid="studio-editor">
      <div className="studio-stage">
        <figure className="studio-frame">
          <div className={`studio-picture studio-picture-${aspect.replace(':', 'x')}`}>
            <Image src={selected.asset.src} alt="" fill className="object-cover" sizes="(min-width: 1100px) 640px, 90vw" />
          </div>
          <figcaption>
            <span className="serif">{timeline.displayName}</span>
            <span>
              {t('creator.studio.photoOf')
                .replace('{n}', String(photoNumber))
                .replace('{total}', String(imageScenes.length))}
            </span>
          </figcaption>
        </figure>

        <div className="studio-panel">
          <div className="studio-panel-head">
            <h2>{t('creator.studio.panelTitle')}</h2>
            <p role="status" aria-live="polite">
              {autosaveLabel(saveUi, locale)}
            </p>
          </div>

          <div className="studio-field">
            <span className="studio-label">{t('creator.studio.shape')}</span>
            <Segmented
              label={t('creator.studio.shape')}
              value={aspect}
              disabled={locked}
              options={SHAPES.map((shape) => ({ value: shape.value, label: t(shape.key), hint: shape.value }))}
              onChange={(value) => runPatch({ op: 'set_aspect', aspect: value }, 'creator.studio.done.shape')}
            />
          </div>

          <div className="studio-field">
            <span className="studio-label">{t('creator.studio.transition')}</span>
            <Segmented
              label={t('creator.studio.transition')}
              value={selected.transitionIn ?? null}
              disabled={locked}
              options={TRANSITIONS.map((item) => ({ value: item.value, label: t(item.key) }))}
              onChange={(value) =>
                runPatch(
                  { op: 'set_transition', sceneId: selected.id, transitionIn: value },
                  'creator.studio.done.transition',
                )
              }
            />
          </div>

          <div className="studio-field">
            <span className="studio-label">{t('creator.studio.length')}</span>
            <div className="studio-stepper">
              <button
                type="button"
                aria-label={t('creator.studio.shorter')}
                disabled={locked || selected.durationFrames <= 60}
                onClick={() =>
                  runPatch(
                    { op: 'set_duration', sceneId: selected.id, durationFrames: Math.max(60, selected.durationFrames - 15) },
                    'creator.studio.done.shorter',
                  )
                }
              >
                −
              </button>
              <output>{t('creator.studio.seconds').replace('{n}', seconds)}</output>
              <button
                type="button"
                aria-label={t('creator.studio.longer')}
                disabled={locked || selected.durationFrames >= 240}
                onClick={() =>
                  runPatch(
                    { op: 'set_duration', sceneId: selected.id, durationFrames: Math.min(240, selected.durationFrames + 15) },
                    'creator.studio.done.longer',
                  )
                }
              >
                +
              </button>
            </div>
          </div>

          <div className="studio-field">
            <span className="studio-label">{t('creator.studio.place')}</span>
            <div className="seg" role="group" aria-label={t('creator.studio.place')}>
              <button
                type="button"
                disabled={locked || sceneIndex <= 0}
                onClick={() =>
                  runPatch(
                    { op: 'move_scene', sceneId: selected.id, toIndex: Math.max(0, sceneIndex - 1) },
                    'creator.studio.done.earlier',
                  )
                }
              >
                ← {t('creator.studio.earlier')}
              </button>
              <button
                type="button"
                disabled={locked || sceneIndex >= timeline.scenes.length - 1}
                onClick={() =>
                  runPatch(
                    {
                      op: 'move_scene',
                      sceneId: selected.id,
                      toIndex: Math.min(timeline.scenes.length - 1, sceneIndex + 1),
                    },
                    'creator.studio.done.later',
                  )
                }
              >
                {t('creator.studio.later')} →
              </button>
            </div>
          </div>

          {followsSongs ? <p className="studio-note">{t('creator.studio.musicNote')}</p> : null}

          <div className="studio-foot">
            <button
              type="button"
              className="album-secondary"
              disabled={pending || !undoAvailable}
              onClick={() => runPatch({ op: 'undo' }, 'creator.studio.done.undo')}
            >
              ↶ {t('creator.studio.undo')}
            </button>
            {saveUi === 'conflict' ? (
              <button type="button" className="album-primary" onClick={() => router.refresh()}>
                {t('creator.studio.reload')}
              </button>
            ) : null}
          </div>
          {status ? (
            <p className="studio-status" role="status">
              {status}
            </p>
          ) : null}
          {error ? (
            <p className="studio-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>

      <div className="studio-strip">
        <h3>{t('creator.studio.strip')}</h3>
        <ol>
          {imageScenes.map((scene, index) => (
            <li key={scene.id}>
              <button
                type="button"
                className={scene.id === selected.id ? 'is-selected' : ''}
                onClick={() => setSelectedId(scene.id)}
                aria-label={t('creator.studio.photoOf')
                  .replace('{n}', String(index + 1))
                  .replace('{total}', String(imageScenes.length))}
                aria-pressed={scene.id === selected.id}
              >
                <Image src={scene.asset.src} alt="" fill className="object-cover" sizes="120px" />
                <span>{index + 1}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
