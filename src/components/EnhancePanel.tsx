'use client';

import Image from 'next/image';
import { enhanceLocales } from '@/components/copy/enhance-locales';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { Button, Card } from '@/components/ui';

type Memory = {
  id: string;
  title: string;
  imagePath: string;
};

type Request = {
  id: string;
  memoryId: string;
  status: string;
  note: string;
  variantPath?: string | null;
  approvedForFilm?: boolean;
};

const ENHANCE_COPY = {
  en: {
    waiting: 'Waiting',
    processing: 'Improving the photo…',
    ready: 'Improved version ready',
    unavailable: 'Could not improve this photo. The original is kept.',
    discarded: 'Discarded. The original is kept.',
    noConsent: 'Switch on photo improvement first.',
    noFilm: 'Make the first film before using an improved photo in it.',
    notReady: 'Wait until the improved version is ready.',
    notBound: 'This improved photo is not used in the film.',
    failed: 'Could not update. Please try again.',
    readyInfo: 'Improved version ready. Compare before and after, then decide.',
    failInfo: 'The photo could not be improved. The original is unchanged.',
    bound: 'The improved photo is now used in the film.',
    restored: 'The original photo is back in the film.',
    discardedInfo: 'Improved version discarded. The original is kept.',
    discardedFilm: 'Improved version discarded and removed from the film. The original is kept.',
    empty: 'Add photos that are ready before improving one.',
    what: 'What this does',
    does: 'Makes gentle, reversible corrections to a photo: contrast, warmth and a little sharpening.',
    doesNot: 'It does not invent detail, change faces or restore missing parts. Your original photo is never changed.',
    consent: 'Allow gentle photo improvement for this tribute. An improved copy is made next to the original; you compare and decide whether the film uses it.',
    ba: 'Before and after',
    baHint: 'Compare side by side, or switch with the Before and After buttons.',
    baGroup: 'Compare before and after',
    before: 'Before (original)',
    after: 'After (improved)',
    beforeTitle: 'BEFORE · ORIGINAL',
    afterTitle: 'AFTER · IMPROVED',
    noVariant: 'No improved version yet.',
    method: 'Gentle correction only. Nothing is added to the photo.',
    prepare: 'Improve this photo',
    update: 'Use the new version in the film',
    approve: 'Use in the film',
    revert: 'Put the original back in the film',
    discard: 'Discard improved version',
    back: 'Back to memories',
    inFilm: 'in the film',
    footer: 'The film only uses an improved photo after you approve it. You can undo this at any time. Originals stay in your library.',
  },
  nl: {
    waiting: 'Wacht',
    processing: 'Foto wordt verbeterd…',
    ready: 'Verbeterde versie klaar',
    unavailable: 'Deze foto kon niet worden verbeterd. Het origineel blijft.',
    discarded: 'Weggegooid. Het origineel blijft.',
    noConsent: 'Zet fotoverbetering eerst aan.',
    noFilm: 'Maak eerst de eerste film voordat je een verbeterde foto erin gebruikt.',
    notReady: 'Wacht tot de verbeterde versie klaar is.',
    notBound: 'Deze verbeterde foto wordt niet in de film gebruikt.',
    failed: 'Bijwerken is niet gelukt. Probeer het opnieuw.',
    readyInfo: 'Verbeterde versie klaar. Vergelijk voor en na en beslis dan.',
    failInfo: 'De foto kon niet worden verbeterd. Het origineel is ongewijzigd.',
    bound: 'De verbeterde foto wordt nu in de film gebruikt.',
    restored: 'De originele foto staat weer in de film.',
    discardedInfo: 'Verbeterde versie weggegooid. Het origineel blijft.',
    discardedFilm: 'Verbeterde versie weggegooid en uit de film gehaald. Het origineel blijft.',
    empty: 'Voeg eerst foto’s toe die klaar zijn.',
    what: 'Wat dit doet',
    does: 'Maakt kleine, omkeerbare correcties aan een foto: contrast, warmte en een beetje verscherping.',
    doesNot: 'Er wordt geen detail verzonnen, er worden geen gezichten aangepast en ontbrekende delen worden niet hersteld. Je originele foto verandert nooit.',
    consent: 'Fotoverbetering toestaan voor deze herdenking. Er wordt een verbeterde kopie naast het origineel gemaakt; jij vergelijkt en beslist of de film die gebruikt.',
    ba: 'Voor en na',
    baHint: 'Vergelijk naast elkaar, of wissel met de knoppen Voor en Na.',
    baGroup: 'Voor en na vergelijken',
    before: 'Voor (origineel)',
    after: 'Na (verbeterd)',
    beforeTitle: 'VOOR · ORIGINEEL',
    afterTitle: 'NA · VERBETERD',
    noVariant: 'Nog geen verbeterde versie.',
    method: 'Alleen een kleine correctie. Er wordt niets aan de foto toegevoegd.',
    prepare: 'Deze foto verbeteren',
    update: 'Nieuwe versie in de film gebruiken',
    approve: 'In de film gebruiken',
    revert: 'Origineel terugzetten in de film',
    discard: 'Verbeterde versie weggooien',
    back: 'Terug naar herinneringen',
    inFilm: 'in de film',
    footer: 'De film gebruikt een verbeterde foto pas als jij die goedkeurt. Je kunt dit altijd terugdraaien. Originelen blijven in je bibliotheek.',
  },
};
type EnhanceCopy = (typeof ENHANCE_COPY)['en'];

function statusLabel(c: EnhanceCopy, status: string): string {
  switch (status) {
    case 'queued':
      return c.waiting;
    case 'processing':
      return c.processing;
    case 'ready_local':
      return c.ready;
    case 'unavailable':
      return c.unavailable;
    case 'rejected':
      return c.discarded;
    default:
      return status;
  }
}

export function EnhancePanel({
  memories,
  consentLocal,
  requests,
  hasTimeline,
  locale = 'en',
}: {
  memories: Memory[];
  consentLocal: boolean;
  requests: Request[];
  hasTimeline: boolean;
  locale?: string;
}) {
  const c: EnhanceCopy =
    locale === 'nl' || locale === 'en'
      ? ENHANCE_COPY[locale]
      : (enhanceLocales[locale as keyof typeof enhanceLocales] ?? ENHANCE_COPY.en);
  const router = useRouter();
  const [consent, setConsent] = useState(consentLocal);
  const [rows, setRows] = useState(requests);
  const [selectedId, setSelectedId] = useState(memories[0]?.id ?? '');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState<'before' | 'after'>('after');
  const selected = memories.find((m) => m.id === selectedId) ?? memories[0];
  const readyVariant = rows.find(
    (r) => r.memoryId === selected?.id && r.status === 'ready_local' && r.id,
  );
  const selectedRows = rows.filter((r) => r.memoryId === selected?.id);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'o' || event.key === 'O' || event.key === 'ArrowLeft') {
        setCompareMode('before');
      }
      if (event.key === 'v' || event.key === 'V' || event.key === 'ArrowRight') {
        setCompareMode('after');
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function upsertRequest(next: Request) {
    setRows((prev) => {
      const without = prev.filter((r) => r.id !== next.id);
      return [next, ...without];
    });
  }

  function post(body: Record<string, unknown>) {
    setError(null);
    startTransition(async () => {
      const response = await fetch('/api/enhancement', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        note?: string;
        request?: Request;
        advanced?: Request;
        consentLocal?: boolean;
        scenesUpdated?: number;
        filmSrc?: string;
        filmReverted?: boolean;
        generative?: boolean;
      };
      if (!response.ok) {
        setError(
          payload.error === 'no_consent'
            ? c.noConsent
            : payload.error === 'no_timeline' || payload.error === 'asset_not_in_timeline'
              ? c.noFilm
              : payload.error === 'not_ready'
                ? c.notReady
                : payload.error === 'not_bound'
                  ? c.notBound
                  : c.failed,
        );
        return;
      }
      if (typeof payload.consentLocal === 'boolean') {
        setConsent(payload.consentLocal);
      }
      if (payload.request) {
        upsertRequest(payload.request);
      }
      if (payload.advanced) {
        upsertRequest(payload.advanced);
      }
      if (body.action === 'request') {
        setCompareMode('after');
        setInfo(
          payload.request?.status === 'ready_local'
            ? c.readyInfo
            : c.failInfo,
        );
      }
      if (body.action === 'use_in_film') {
        setInfo(
          c.bound,
        );
      }
      if (body.action === 'revert_film') {
        setInfo(c.restored);
      }
      if (body.action === 'reject') {
        setInfo(
          payload.filmReverted ? c.discardedFilm : c.discardedInfo,
        );
      }
      router.refresh();
    });
  }

  if (!selected) {
    return (
      <Card soft className="!p-7">
        <p className="m-0 text-[color:var(--muted)]">
          {c.empty}
        </p>
      </Card>
    );
  }

  const afterReady = Boolean(readyVariant);

  return (
    <>
      <Card className="!p-5 mb-5" data-testid="enhance-capability">
        <div className="text-[12px] font-bold tracking-[0.08em] text-[color:var(--accent)] mb-2">
          {c.what}
        </div>
        <p className="m-0 text-[14px] text-[color:var(--ink)]">
          {c.does}
        </p>
        <p className="mt-2 mb-0 text-[14px] text-[color:var(--muted)]">
          {c.doesNot}
        </p>
      </Card>

      <Card className="!p-5 mb-5">
        <label className="flex items-start gap-3 text-[14px]">
          <input
            type="checkbox"
            checked={consent}
            disabled={pending}
            onChange={(e) => post({ action: 'consent', granted: e.target.checked })}
          />
          <span>
            {c.consent}
          </span>
        </label>
      </Card>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[12px] font-bold tracking-[0.08em] text-[color:var(--accent)]">
            {c.ba}
          </div>
          <p className="m-0 mt-1 text-[14px] text-[color:var(--muted)]">
            {c.baHint}
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={c.baGroup}>
          <Button
            variant={compareMode === 'before' ? 'primary' : 'secondary'}
            onClick={() => setCompareMode('before')}
          >
            {c.before}
          </Button>
          <Button
            variant={compareMode === 'after' ? 'primary' : 'secondary'}
            disabled={!afterReady}
            onClick={() => setCompareMode('after')}
          >
            {c.after}
          </Button>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2 mb-5">
        <Card className="!p-4" data-testid="enhance-before">
          <div className="text-[12px] font-bold text-[color:var(--accent)] mb-3">
            {c.beforeTitle}
          </div>
          <div
            className={`relative h-[280px] rounded-[10px] overflow-hidden ${
              compareMode === 'before' ? 'ring-2 ring-[color:var(--accent)]' : ''
            }`}
          >
            <Image src={selected.imagePath} alt="" fill className="object-cover" sizes="480px" />
          </div>
          <p className="text-[14px] text-[color:var(--muted)] mt-3 mb-0">{selected.title}</p>
        </Card>
        <Card className="!p-4" data-testid="enhance-after">
          <div className="text-[12px] font-bold text-[color:var(--accent)] mb-3">
            {c.afterTitle}
          </div>
          {readyVariant ? (
            <div
              className={`relative h-[280px] rounded-[10px] overflow-hidden ${
                compareMode === 'after' ? 'ring-2 ring-[color:var(--accent)]' : ''
              }`}
            >
              <img
                src={`/api/enhancement/variant/${readyVariant.id}`}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="relative h-[280px] rounded-[10px] overflow-hidden bg-[color:var(--bg)] grid place-items-center px-6 text-center text-[color:var(--muted)]">
              {c.noVariant}
            </div>
          )}
          <p className="text-[14px] text-[color:var(--muted)] mt-3 mb-0">
            {c.method}
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-3 mb-4">
        {memories.slice(0, 8).map((m) => (
          <Button
            key={m.id}
            variant={m.id === selected.id ? 'primary' : 'secondary'}
            onClick={() => {
              setSelectedId(m.id);
              setCompareMode('after');
            }}
          >
            {m.title.slice(0, 24)}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3" data-testid="enhance-family-actions">
        <Button
          disabled={pending || !consent}
          onClick={() => post({ action: 'request', memoryId: selected.id })}
        >
          {c.prepare}
        </Button>
        <Button
          variant="secondary"
          disabled={pending || !readyVariant || !hasTimeline}
          onClick={() =>
            readyVariant ? post({ action: 'use_in_film', requestId: readyVariant.id }) : undefined
          }
        >
          {readyVariant?.approvedForFilm ? c.update : c.approve}
        </Button>
        <Button
          variant="secondary"
          disabled={pending || !readyVariant?.approvedForFilm}
          onClick={() =>
            readyVariant ? post({ action: 'revert_film', requestId: readyVariant.id }) : undefined
          }
        >
          {c.revert}
        </Button>
        <Button
          variant="ghost"
          disabled={pending || !readyVariant}
          onClick={() =>
            readyVariant ? post({ action: 'reject', requestId: readyVariant.id }) : undefined
          }
        >
          {c.discard}
        </Button>
        <Button href="/memories" variant="ghost">
          {c.back}
        </Button>
      </div>
      <p className="text-[14px] text-[color:var(--muted)] mt-4">
        {c.footer}
      </p>
      {info ? (
        <p className="text-[14px] mt-2" role="status">
          {info}
        </p>
      ) : null}
      {error ? (
        <p className="text-[14px] text-[color:var(--accent)] mt-2" role="alert">
          {error}
        </p>
      ) : null}
      {selectedRows.length > 0 ? (
        <ul className="list-none p-0 mt-4 grid gap-2 text-[14px] text-[color:var(--muted)]">
          {selectedRows.slice(0, 8).map((r) => (
            <li key={r.id} data-testid={`enhance-status-${r.status}`}>
              {statusLabel(c, r.status)}
              {r.approvedForFilm ? ` · ${c.inFilm}` : ''}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
