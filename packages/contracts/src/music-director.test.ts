import { describe, expect, it } from 'vitest';

import { parseMusicDirectorPlan } from './music-director';

describe('MusicDirectorPlan contract', () => {
  it('reads a plan saved with the earlier three moments and adds songs 2-4 in service order', () => {
    const plan = parseMusicDirectorPlan({
      schemaVersion: 1,
      rightsConfirmed: true,
      slots: [
        {
          id: 'opening',
          label: 'Opening',
          order: 0,
          sourceState: 'venue_playback',
          song: { title: 'Processional', artist: '', linkUrl: null, linkPlatform: null, catalogTrackKey: null, notes: '' },
        },
        {
          id: 'memories',
          label: 'Memories',
          order: 1,
          sourceState: 'song_identified',
          song: {
            title: 'Amazing Grace',
            artist: 'Traditional',
            linkUrl: 'https://open.spotify.com/track/x',
            linkPlatform: 'spotify',
            catalogTrackKey: null,
            notes: '',
          },
        },
        {
          id: 'farewell',
          label: 'Farewell',
          order: 2,
          sourceState: 'audio_available',
          song: {
            title: 'Gentle Rise',
            artist: 'Fixtures',
            linkUrl: null,
            linkPlatform: null,
            catalogTrackKey: 'gentle-rise',
            notes: '',
          },
        },
      ],
      speechPauses: [
        {
          id: 'pause_1',
          afterSlot: 'memories',
          label: 'Eulogy',
          waitingNote: 'Resume when ready',
          enabled: true,
        },
      ],
    });
    expect(plan.slots.map((slot) => slot.id)).toEqual([
      'opening',
      'memories',
      'song2',
      'song3',
      'song4',
      'farewell',
    ]);
    expect(plan.slots.map((slot) => slot.label)).toEqual([
      'Entrance',
      'Song 1',
      'Song 2',
      'Song 3',
      'Song 4',
      'Exit',
    ]);
    expect(plan.slots.map((slot) => slot.order)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(plan.slots[1]?.song.title).toBe('Amazing Grace');
    expect(plan.slots[5]?.song.title).toBe('Gentle Rise');
    expect(plan.slots[2]?.sourceState).toBe('empty');
    expect(plan.speechPauses[0]?.afterSlot).toBe('memories');
  });

  it('accepts a speech pause after any of the six moments', () => {
    const plan = parseMusicDirectorPlan({
      slots: [{ id: 'song3', label: 'Song 3', order: 3 }],
      speechPauses: [{ id: 'pause_song3', afterSlot: 'song3', label: 'Poem' }],
    });
    expect(plan.slots).toHaveLength(6);
    expect(plan.speechPauses[0]?.afterSlot).toBe('song3');
  });
});
