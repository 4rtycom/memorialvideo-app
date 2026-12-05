'use client';

import type { TimelineContract } from '@memorialvideo/contracts';
import { totalDurationFrames } from '@memorialvideo/contracts';
import type { PlayerRef } from '@remotion/player';
import dynamic from 'next/dynamic';
import { useMemo, type RefObject } from 'react';
import { absolutizeTimeline } from '@/lib/timeline-client';
import { creatorT } from '@/lib/creator-ui-messages';

const Inner = dynamic(() => import('./RemotionCinemaPlayerInner').then((m) => m.RemotionCinemaPlayerInner), {
  ssr: false,
  loading: () => (
    <div className="player mb-5">
      <div className="relative aspect-[1006/412] bg-[color:var(--cinema)] flex items-center justify-center text-white">
        Loading your film…
      </div>
    </div>
  ),
});

export function RemotionCinemaPlayer({
  timeline,
  origin,
  playerRef,
  showControls = true,
  showMeta = true,
  className = 'player mb-5',
  emptyText = 'Make the first film to watch it here.',
}: {
  timeline: TimelineContract | null;
  origin: string;
  playerRef?: RefObject<PlayerRef | null>;
  showControls?: boolean;
  showMeta?: boolean;
  emptyText?: string;
  className?: string;
}) {
  const playerTimeline = useMemo(() => {
    if (!timeline) return null;
    return absolutizeTimeline(timeline, origin);
  }, [timeline, origin]);

  if (!playerTimeline) {
    return (
      <div className={className}>
        <div className="relative aspect-[1006/412] bg-[color:var(--cinema)] flex items-center justify-center text-white px-6 text-center">
          {emptyText}
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      <Inner
        timeline={playerTimeline}
        durationInFrames={totalDurationFrames(playerTimeline)}
        playerRef={playerRef}
        showControls={showControls}
      />
      {showMeta ? (
        <div className="bg-[color:var(--cinema)] px-5 py-3 text-white/80 text-[12px]">
          {creatorT(playerTimeline.locale, 'creator.cinema.yourFilm')} · {playerTimeline.width}×{playerTimeline.height}
          {playerTimeline.watermark ? ` · ${creatorT(playerTimeline.locale, 'creator.cinema.draft')}` : ''}
        </div>
      ) : null}
    </div>
  );
}
