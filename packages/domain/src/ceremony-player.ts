import {
  formatTimelineClock,
  sceneStartFrame,
  totalDurationFrames,
  type CeremonySpeechPause,
  type MusicDirectorSlotId,
  type TimelineContract,
} from '@memorialvideo/contracts';

import { resolveMomentFrameRanges, type MomentFrameRange } from './ceremony-music';

/** Position (1-based) of a service song: from the given order, else from its id. */
function serviceSongPosition(afterSlot: string, order?: readonly string[]): number {
  const index = order?.indexOf(afterSlot) ?? -1;
  if (index >= 0) return index + 1;
  if (afterSlot === 'memories') return 1;
  const n = Number(afterSlot.replace(/^song/, ''));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export type CeremonyCueKind = 'chapter' | 'speech_pause';

export type CeremonyRunningOrderItem = {
  id: string;
  kind: CeremonyCueKind;
  title: string;
  startFrame: number;
  startLabel: string;
  waitingNote?: string;
  /** Interactive player auto-stops here for live words. */
  autoPause: boolean;
};

/**
 * Frame where a speech pause waits: after the named music slot finishes,
 * or at 0 when the pause is before Opening.
 */
export function resolveSpeechPauseFrame(
  timeline: TimelineContract,
  afterSlot: MusicDirectorSlotId | null,
  /** Filled-in service songs in order (entrance and exit excluded). */
  serviceSongOrder?: readonly string[],
): number {
  const total = totalDurationFrames(timeline);
  if (!afterSlot) {
    return 0;
  }
  const ranges = resolveMomentFrameRanges(timeline);
  const hold = (frame: number) => Math.max(0, Math.min(total - 1, frame - 1));
  if (afterSlot === 'opening') {
    const range: MomentFrameRange | null = ranges.opening ?? null;
    return range ? hold(range.endFrame) : 0;
  }
  if (afterSlot === 'farewell') {
    const range: MomentFrameRange | null = ranges.closing ?? null;
    return range ? hold(range.endFrame) : Math.max(0, total - 1);
  }
  // Song N of the service: the body of the film is split over the songs that were filled in.
  const songIndex = serviceSongPosition(afterSlot, serviceSongOrder);
  const filled = Math.max(songIndex, serviceSongOrder?.length || 4);
  const body = ranges.tribute ?? { startFrame: 0, endFrame: total };
  const span = Math.max(0, body.endFrame - body.startFrame);
  // Hold on the last frame of that part so the still is stable for the operator.
  return hold(body.startFrame + Math.round((span * songIndex) / filled));
}

export function buildCeremonyRunningOrder(input: {
  timeline: TimelineContract;
  speechPauses?: readonly CeremonySpeechPause[] | null;
  /** Filled-in service songs in order, to place pauses between them. */
  serviceSongOrder?: readonly string[];
}): CeremonyRunningOrderItem[] {
  const { timeline } = input;
  const items: CeremonyRunningOrderItem[] = [];

  for (const scene of timeline.scenes) {
    if (scene.type !== 'chapter') continue;
    const startFrame = sceneStartFrame(timeline, scene.id);
    items.push({
      id: scene.id,
      kind: 'chapter',
      title: scene.title,
      startFrame,
      startLabel: formatTimelineClock(startFrame, timeline.fps),
      autoPause: false,
    });
  }

  const pauses = (input.speechPauses ?? []).filter((pause) => pause.enabled);
  for (const pause of pauses) {
    const startFrame = resolveSpeechPauseFrame(timeline, pause.afterSlot, input.serviceSongOrder);
    items.push({
      id: pause.id,
      kind: 'speech_pause',
      title: pause.label,
      startFrame,
      startLabel: formatTimelineClock(startFrame, timeline.fps),
      waitingNote: pause.waitingNote || undefined,
      autoPause: true,
    });
  }

  items.sort((a, b) => {
    if (a.startFrame !== b.startFrame) return a.startFrame - b.startFrame;
    // Speech holds after a chapter at the same clock should list after the chapter.
    if (a.kind === b.kind) return a.id.localeCompare(b.id);
    return a.kind === 'chapter' ? -1 : 1;
  });

  return items;
}

/** Next auto-pause frame strictly after `fromFrame` (exclusive). */
export function nextAutoPauseFrame(
  order: readonly CeremonyRunningOrderItem[],
  fromFrame: number,
): number | null {
  const next = order.find((item) => item.autoPause && item.startFrame > fromFrame);
  return next?.startFrame ?? null;
}

export function ceremonyRunningOrderForCueSheet(
  order: readonly CeremonyRunningOrderItem[],
): Array<{ title: string; startLabel: string }> {
  return order.map((item) => ({
    title:
      item.kind === 'speech_pause'
        ? `⏸ Live words — ${item.title}${item.waitingNote ? ` (${item.waitingNote})` : ''}`
        : item.title,
    startLabel: item.startLabel,
  }));
}
