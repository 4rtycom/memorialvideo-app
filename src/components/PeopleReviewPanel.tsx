'use client';

import { useEffect, useState, useTransition } from 'react';
import { peopleLocales } from '@/components/copy/people-members-locales';
import { Button, Card, ErrorState } from '@/components/ui';

type Overview = {
  consent: { state: string; localApproved: boolean; version: number };
  processingAllowed: boolean;
  detectionEngine: { available: false; status: string; note: string };
  profiles: Array<{
    id: string;
    displayLabel: string;
    approvedForStory: boolean;
    approvedForFilm: boolean;
  }>;
  clusters: unknown[];
  observations: unknown[];
};

const PEOPLE_COPY = {
  en: {
    title: 'People in this tribute',
    body: 'Add the names of people who appear in the photos. Nothing is recognised automatically: only names you add yourself are kept.',
    loading: 'Loading…', loadFailed: 'Could not load names.', safe: 'Your tribute work is still safe.', retry: 'Retry',
    on: 'Names are switched on for this tribute.', off: 'Names are switched off. Switch them on to add names.',
    allow: 'Switch on names', stop: 'Switch off names',
    allowed: 'Names switched on.', stopped: 'Names switched off.',
    needConsent: 'Switch on names before adding one.', saveFailed: 'Could not save. Please try again.',
    labels: 'Names', placeholder: 'e.g. Aunt Maria', name: 'Name', add: 'Add name', saved: 'Name saved.', none: 'No names yet.',
  },
  nl: {
    title: 'Mensen in deze herdenking',
    body: 'Voeg de namen toe van mensen die op de foto’s staan. Er wordt niets automatisch herkend: alleen namen die je zelf toevoegt worden bewaard.',
    loading: 'Laden…', loadFailed: 'Namen laden is niet gelukt.', safe: 'Je werk aan de herdenking is veilig.', retry: 'Opnieuw',
    on: 'Namen staan aan voor deze herdenking.', off: 'Namen staan uit. Zet ze aan om namen toe te voegen.',
    allow: 'Namen aanzetten', stop: 'Namen uitzetten',
    allowed: 'Namen staan aan.', stopped: 'Namen staan uit.',
    needConsent: 'Zet namen eerst aan.', saveFailed: 'Opslaan is niet gelukt. Probeer het opnieuw.',
    labels: 'Namen', placeholder: 'bijv. tante Maria', name: 'Naam', add: 'Naam toevoegen', saved: 'Naam opgeslagen.', none: 'Nog geen namen.',
  },
};

export function PeopleReviewPanel({ locale = 'en' }: { locale?: string }) {
  const c =
    locale === 'nl' || locale === 'en'
      ? PEOPLE_COPY[locale]
      : (peopleLocales[locale as keyof typeof peopleLocales] ?? PEOPLE_COPY.en);
  const [data, setData] = useState<Overview | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [status, setStatus] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [pending, startTransition] = useTransition();

  function reload() {
    setLoadState('loading');
    void fetch('/api/people')
      .then(async (r) => {
        if (!r.ok) {
          setLoadState('failed');
          return;
        }
        setData((await r.json()) as Overview);
        setLoadState('ready');
      })
      .catch(() => setLoadState('failed'));
  }

  useEffect(() => {
    reload();
  }, []);

  function post(body: Record<string, unknown>, okMessage: string) {
    setStatus(null);
    startTransition(async () => {
      const response = await fetch('/api/people', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as { error?: string };
        setStatus(
          err.error === 'consent_required' ? c.needConsent : c.saveFailed,
        );
        return;
      }
      setData((await response.json()) as Overview);
      setStatus(okMessage);
      setLoadState('ready');
    });
  }

  return (
    <Card className="!p-7 mt-5" data-testid="people-review-panel">
      <h2 className="serif text-[30px] m-0 mb-2">{c.title}</h2>
      <p className="text-[color:var(--muted)] mb-3">{c.body}</p>

      {loadState === 'loading' ? (
        <p className="text-[14px] text-[color:var(--muted)]">{c.loading}</p>
      ) : null}
      {loadState === 'failed' ? (
        <ErrorState
          title={c.loadFailed}
          body={c.safe}
          action={
            <Button variant="secondary" onClick={reload}>
              {c.retry}
            </Button>
          }
        />
      ) : null}

      {data ? (
        <>
          <p className="text-[14px] mb-3">{data.consent.localApproved ? c.on : c.off}</p>
          <div className="flex flex-wrap gap-3 mb-5">
            {!data.consent.localApproved ? (
              <Button
                disabled={pending}
                onClick={() =>
                  post(
                    { action: 'grant_local', expectedVersion: data.consent.version },
                    c.allowed,
                  )
                }
              >
                {c.allow}
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() => post({ action: 'revoke' }, c.stopped)}
                >
                  {c.stop}
                </Button>
              </>
            )}
          </div>

          <h3 className="serif text-[22px] m-0 mb-2">{c.labels}</h3>
          <div className="flex flex-wrap gap-2 mb-3">
            <input
              className="field flex-1 min-w-[180px]"
              value={label}
              maxLength={80}
              placeholder={c.placeholder} aria-label={c.name}
              onChange={(e) => setLabel(e.target.value)}
              disabled={!data.processingAllowed || pending}
            />
            <Button
              disabled={!data.processingAllowed || pending || label.trim().length < 1}
              onClick={() => {
                post(
                  {
                    action: 'add_label',
                    displayLabel: label.trim(),
                    approvedForStory: true,
                    approvedForFilm: false,
                  },
                  c.saved,
                );
                setLabel('');
              }}
            >
              {c.add}
            </Button>
          </div>
          {data.profiles.length === 0 ? (
            <p className="text-[14px] text-[color:var(--muted)] m-0">{c.none}</p>
          ) : (
            <ul className="list-none p-0 m-0 grid gap-2 text-[14px]">
              {data.profiles.map((p) => (
                <li key={p.id} className="text-[color:var(--muted)]">
                  {p.displayLabel}
                </li>
              ))}
            </ul>
          )}

        </>
      ) : null}
      {status ? (
        <p className="text-[14px] text-[color:var(--primary)] mt-3 mb-0" role="status">
          {status}
        </p>
      ) : null}
    </Card>
  );
}
