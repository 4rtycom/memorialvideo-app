import { describe, expect, it } from 'vitest';
import { LAUNCH_LANGUAGES } from '@memorialvideo/contracts';
import { CREATOR_UI_KEYS, creatorT } from '@/lib/creator-ui-messages';
import { FILL_LANGUAGES, localeFill } from '@/lib/creator-locale-fill';

const placeholders = (text: string) => [...text.matchAll(/\{[a-zA-Z]+\}/g)].map((m) => m[0]).sort();
// Words that are the same in many languages.
const SAME_EVERYWHERE = new Set(['creator.legal.cookies', 'creator.legal.privacy', 'creator.legal.contact', 'creator.auth.email', 'creator.auth.password', 'creator.collab.previewMeta', 'creator.music.album.colMoment', 'creator.nav.styles']);

describe('locale fills', () => {
  const known = new Set<string>(CREATOR_UI_KEYS);
  for (const language of FILL_LANGUAGES) {
    it(`${language}: every key exists and keeps its placeholders`, () => {
      const fill = localeFill(language);
      const unknown = Object.keys(fill).filter((key) => !known.has(key));
      expect(unknown).toEqual([]);
      const broken = Object.entries(fill).filter(
        ([key, value]) => placeholders(value).join() !== placeholders(creatorT('en', key as never)).join(),
      );
      expect(broken.map(([key]) => key)).toEqual([]);
    });
  }

  it('leaves no English behind in completed languages', () => {
    for (const language of FILL_LANGUAGES) {
      expect(LAUNCH_LANGUAGES).toContain(language);
      const left = CREATOR_UI_KEYS.filter(
        (key) => !SAME_EVERYWHERE.has(key) && creatorT(language, key) === creatorT('en', key),
      );
      expect(left, language).toEqual([]);
    }
  });
});
