'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { TimelineContract } from '@memorialvideo/contracts';
import { Button, ErrorState } from '@/components/ui';
import {
  classifyShareRedeemFailure,
  shareRedeemMessage,
} from '@/lib/async-ui';

const RemotionCinemaPlayer = dynamic(
  () =>
    import('@/components/RemotionCinemaPlayer').then((mod) => mod.RemotionCinemaPlayer),
  { ssr: false, loading: () => <p className="text-[color:var(--muted)]">Loading player…</p> },
);

function viewerLocale(): string {
  if (typeof document !== 'undefined' && document.cookie.includes('mv_locale=nl')) return 'nl';
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('nl') ? 'nl' : 'en';
}

export function PrivateWatch() {
  const [timeline, setTimeline] = useState<TimelineContract | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [nl, setNl] = useState(false);
  useEffect(() => {
    setNl(navigator.language.toLowerCase().startsWith('nl') || document.cookie.includes('mv_locale=nl'));
  }, []);
  const [retryable, setRetryable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [, startTransition] = useTransition();
  const tokenRef = useRef('');
  const started = useRef(false);

  function redeem() {
    const token = tokenRef.current;
    if (!token) {
      setLoading(false);
      setError(shareRedeemMessage('incomplete', viewerLocale()));
      setRetryable(false);
      return;
    }
    setLoading(true);
    setError(null);
    setRetryable(false);
    startTransition(async () => {
      try {
        const response = await fetch('/api/shares/redeem', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        if (!response.ok) {
          setLoading(false);
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          const reason = body.error;
          setError(shareRedeemMessage(reason, viewerLocale()));
          setRetryable(classifyShareRedeemFailure(reason) === 'retryable');
          return;
        }
        const body = (await response.json()) as {
          displayName: string;
          timeline: TimelineContract | null;
          hasTimeline: boolean;
        };
        setDisplayName(body.displayName);
        setTimeline(body.timeline);
        setLoading(false);
        // Keep the link in the address bar: it is the viewing key, so refreshing or forwarding it must keep working.
      } catch {
        setLoading(false);
        setError(shareRedeemMessage('unavailable', viewerLocale()));
        setRetryable(true);
      }
    });
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    const token = params.get('t') ?? '';
    if (!token || token.length < 16) {
      setLoading(false);
      setError(shareRedeemMessage('incomplete', viewerLocale()));
      setRetryable(false);
      return;
    }
    tokenRef.current = token;
    redeem();
  }, []);

  if (loading) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <p className="eyebrow">{nl ? 'PRIVÉ BEKIJKEN' : 'PRIVATE VIEWING'}</p>
        <h1 className="serif text-[40px] m-0">{nl ? 'Openen…' : 'Opening…'}</h1>
      </main>
    );
  }

  if (error || !timeline) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <p className="eyebrow">{nl ? 'PRIVÉ BEKIJKEN' : 'PRIVATE VIEWING'}</p>
        <h1 className="serif text-[40px] m-0 mb-4">{nl ? 'Afspelen lukt niet' : 'Unable to play'}</h1>
        <div className="max-w-md mx-auto text-left">
          <ErrorState
            title={error ?? (nl ? 'Voor deze link is nog geen film beschikbaar.' : 'There is no film for this link yet.')}
            body={nl ? 'Vraag de familie om een nieuwe link als dit zo blijft.' : 'Ask the family for a new link if this does not change.'}
            action={
              retryable ? (
                <Button onClick={redeem}>{nl ? 'Opnieuw proberen' : 'Try again'}</Button>
              ) : undefined
            }
          />
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto px-6 py-10">
      <p className="eyebrow">{nl ? 'PRIVÉ BEKIJKEN' : 'PRIVATE VIEWING'}</p>
      <h1 className="serif text-[42px] m-0 mb-2">{displayName}</h1>
      <p className="text-[color:var(--muted)] mb-6">
        {nl ? 'Alleen mensen met deze link kunnen de film bekijken.' : 'Only people with this link can watch this film.'}
      </p>
      <RemotionCinemaPlayer
        timeline={timeline}
        origin={typeof window !== 'undefined' ? window.location.origin : ''}
      />
    </main>
  );
}
