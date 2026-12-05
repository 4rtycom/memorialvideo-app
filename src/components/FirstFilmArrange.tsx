'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { LaunchLanguage } from '@memorialvideo/contracts';
import { Button } from '@/components/ui';
import { creatorT } from '@/lib/creator-ui-messages';

export function FirstFilmArrange({
  canArrange,
  alreadyReady,
  locale = 'en',
}: {
  canArrange: boolean;
  alreadyReady: boolean;
  locale?: LaunchLanguage;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const autoStarted = useRef(false);

  // The page tells the family the film is on its way, so start it on arrival instead of waiting for a
  // second click on the same action they just chose.
  useEffect(() => {
    if (alreadyReady || !canArrange || autoStarted.current) return;
    autoStarted.current = true;
    arrange();
  }, [alreadyReady, canArrange]);

  if (alreadyReady) {
    return (
      <Button href="/film" className="btn-block">
        {creatorT(locale, 'creator.creating.watchFilm')}
      </Button>
    );
  }

  function arrange() {
    setError(null);
    startTransition(async () => {
      // Each call moves one stage; keep going until the film is ready so one click is enough.
      for (let step = 0; step < 8; step += 1) {
        const response = await fetch('/api/tributes/active/first-film', { method: 'POST' });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          if (body.error === 'already_ready') break;
          setError(
            body.error === 'need_more_memories'
              ? creatorT(locale, 'creator.creating.errorNeedMore')
              : creatorT(locale, 'creator.creating.errorAdvance'),
          );
          router.refresh();
          return;
        }
        const body = (await response.json()) as { stage?: string };
        router.refresh();
        if (body.stage === 'ready_to_review') break;
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Button onClick={arrange} disabled={!canArrange || pending} className={pending ? 'opacity-70' : ''}>
        {pending
          ? creatorT(locale, 'creator.creating.arranging')
          : canArrange
            ? creatorT(locale, 'creator.creating.arrangeCta')
            : creatorT(locale, 'creator.creating.needMore')}
      </Button>
      {error ? (
        <p className="text-[12px] text-red-700 m-0" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
