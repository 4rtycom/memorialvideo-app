import { describe, expect, it } from 'vitest';

import {
  buildCeremonyRunningOrder,
  nextAutoPauseFrame,
  resolveSpeechPauseFrame,
} from './ceremony-player';
import { buildInitialTimeline } from './sequence';

describe('ceremony player cues', () => {
  const timeline = buildInitialTimeline({
    displayName: 'River',
    locale: 'en',
    themeKey: 'timeless',
    chapters: ['Early years', 'Later years'],
    assets: [
      { id: 'a1', type: 'image', src: 'blob:1', capturedAt: null },
      { id: 'a2', type: 'image', src: 'blob:2', capturedAt: null },
    ],
  });

  it('resolves speech pauses after Opening / Memories / Farewell moments', () => {
    const beforeOpening = resolveSpeechPauseFrame(timeline, null);
    const afterOpening = resolveSpeechPauseFrame(timeline, 'opening');
    const afterMemories = resolveSpeechPauseFrame(timeline, 'memories');
    const afterFarewell = resolveSpeechPauseFrame(timeline, 'farewell');

    expect(beforeOpening).toBe(0);
    expect(afterOpening).toBeGreaterThan(0);
    expect(afterMemories).toBeGreaterThan(afterOpening);
    expect(afterFarewell).toBeGreaterThanOrEqual(afterMemories);
  });

  it('places pauses after songs 1-4 in order between entrance and exit', () => {
    const frames = (['opening', 'memories', 'song2', 'song3', 'song4', 'farewell'] as const).map(
      (slot) => resolveSpeechPauseFrame(timeline, slot),
    );
    for (let index = 1; index < frames.length; index += 1) {
      expect(frames[index]).toBeGreaterThan(frames[index - 1]!);
    }
  });

  it('puts a pause after the last filled-in song at the end of the service part', () => {
    const afterSong2Of2 = resolveSpeechPauseFrame(timeline, 'song2', ['memories', 'song2']);
    const afterSong4Of4 = resolveSpeechPauseFrame(timeline, 'song4', ['memories', 'song2', 'song3', 'song4']);
    expect(afterSong2Of2).toBe(afterSong4Of4);
    expect(resolveSpeechPauseFrame(timeline, 'memories', ['memories', 'song2'])).toBeLessThan(afterSong2Of2);
  });

  it('places pauses by the family\'s song order, not by id', () => {
    // Song 7 was added and moved to the front.
    const order = ['song7', 'memories', 'song2'];
    const afterFirst = resolveSpeechPauseFrame(timeline, 'song7', order);
    const afterLast = resolveSpeechPauseFrame(timeline, 'song2', order);
    expect(afterFirst).toBeLessThan(resolveSpeechPauseFrame(timeline, 'memories', order));
    expect(afterLast).toBeGreaterThan(afterFirst);
  });

  it('builds a running order with chapters and auto-pause speech cues', () => {
    const order = buildCeremonyRunningOrder({
      timeline,
      speechPauses: [
        {
          id: 'pause_memories',
          afterSlot: 'memories',
          label: 'Family tribute',
          waitingNote: 'Resume when ready',
          enabled: true,
        },
        {
          id: 'pause_disabled',
          afterSlot: 'opening',
          label: 'Skipped',
          waitingNote: '',
          enabled: false,
        },
      ],
    });

    expect(order.some((item) => item.kind === 'chapter' && item.title === 'Early years')).toBe(true);
    const speech = order.find((item) => item.id === 'pause_memories');
    expect(speech?.autoPause).toBe(true);
    expect(speech?.title).toBe('Family tribute');
    expect(order.some((item) => item.id === 'pause_disabled')).toBe(false);

    const afterFirst = nextAutoPauseFrame(order, -1);
    expect(afterFirst).toBe(speech?.startFrame);
    expect(nextAutoPauseFrame(order, speech!.startFrame)).toBeNull();
  });
});
