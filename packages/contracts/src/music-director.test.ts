import { describe, expect, it } from 'vitest';

import { isServiceSongSlot, nextServiceSongId, parseMusicDirectorPlan } from './music-director';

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

  it('keeps the moments a family chose once they added or removed songs', () => {
    const plan = parseMusicDirectorPlan({
      slotsCustomized: true,
      slots: [
        { id: 'farewell', label: 'Exit', order: 9 },
        { id: 'song7', label: 'Song 7', order: 2 },
        { id: 'memories', label: 'Song 1', order: 1 },
      ],
      speechPauses: [
        { id: 'pause_song7', afterSlot: 'song7', label: 'Poem' },
        { id: 'pause_gone', afterSlot: 'song3', label: 'Removed moment' },
      ],
    });
    expect(plan.slots.map((slot) => slot.id)).toEqual(['memories', 'song7', 'farewell']);
    expect(plan.slots.map((slot) => slot.order)).toEqual([0, 1, 2]);
    expect(plan.speechPauses.map((pause) => pause.id)).toEqual(['pause_song7']);
  });

  it('allows a plan without any moments when the family removed them all', () => {
    const plan = parseMusicDirectorPlan({ slotsCustomized: true, slots: [] });
    expect(plan.slots).toEqual([]);
  });

  it('gives new songs the first free id', () => {
    expect(nextServiceSongId(['opening', 'farewell'])).toBe('memories');
    expect(nextServiceSongId(['memories', 'song2', 'song4'])).toBe('song3');
    expect(isServiceSongSlot('song12')).toBe(true);
    expect(isServiceSongSlot('farewell')).toBe(false);
  });

  it('rejects unknown moment ids', () => {
    expect(() =>
      parseMusicDirectorPlan({ slotsCustomized: true, slots: [{ id: 'encore', label: 'X', order: 0 }] }),
    ).toThrow();
  });
});
