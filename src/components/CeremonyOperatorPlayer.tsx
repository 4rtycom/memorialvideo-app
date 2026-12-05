'use client';

import type {
  CeremonySpeechPause,
  LaunchLanguage,
  TimelineContract,
} from '@memorialvideo/contracts';
import { CeremonyPlayer } from '@/components/CeremonyPlayer';

/**
 * Gate A rehearsal entry — now backs onto the Gate B interactive Ceremony Player.
 */
export function CeremonyOperatorPlayer({
  timeline,
  origin,
  speechPauses = [],
  serviceSongOrder,
  locale = 'en',
}: {
  locale?: LaunchLanguage;
  timeline: TimelineContract | null;
  origin: string;
  speechPauses?: readonly CeremonySpeechPause[] | null;
  serviceSongOrder?: readonly string[];
}) {
  return (
    <CeremonyPlayer
      timeline={timeline}
      origin={origin}
      speechPauses={speechPauses}
      serviceSongOrder={serviceSongOrder}
      compact
      locale={locale}
    />
  );
}
