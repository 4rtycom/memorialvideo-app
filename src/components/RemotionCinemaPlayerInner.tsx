'use client';

import { Player, Thumbnail, type PlayerRef } from '@remotion/player';
import type { TimelineContract } from '@memorialvideo/contracts';
import { MemorialComposition } from '@memorialvideo/video/composition';
import type { RefObject } from 'react';

/** First frame where the opening scene has fully faded in (fades are at most 16 frames). */
const POSTER_FRAME = 24;

export function RemotionCinemaPlayerInner({
  timeline,
  durationInFrames,
  playerRef,
  showControls = true,
}: {
  timeline: TimelineContract;
  durationInFrames: number;
  playerRef?: RefObject<PlayerRef | null>;
  /** Ceremony operator mode hides Remotion chrome — operator panel owns transport. */
  showControls?: boolean;
}) {
  return (
    <Player
      ref={playerRef}
      component={MemorialComposition}
      inputProps={timeline}
      durationInFrames={durationInFrames}
      compositionWidth={timeline.width}
      compositionHeight={timeline.height}
      fps={timeline.fps}
      style={{
        width: '100%',
        aspectRatio: `${timeline.width} / ${timeline.height}`,
        background: '#101b21',
      }}
      controls={showControls}
      autoPlay={false}
      showPosterWhenUnplayed
      renderPoster={() => (
        <Thumbnail
          component={MemorialComposition}
          inputProps={timeline}
          frameToDisplay={Math.min(POSTER_FRAME, Math.max(0, durationInFrames - 1))}
          durationInFrames={durationInFrames}
          compositionWidth={timeline.width}
          compositionHeight={timeline.height}
          fps={timeline.fps}
          style={{ width: '100%', height: '100%' }}
        />
      )}
      acknowledgeRemotionLicense
      errorFallback={() => (
        <p className="text-white p-6 m-0" role="alert">
          Preview failed to load. Your film is still saved.
        </p>
      )}
    />
  );
}
