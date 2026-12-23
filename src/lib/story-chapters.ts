import { LAUNCH_LANGUAGES, type LaunchLanguage } from '@memorialvideo/contracts';
import { creatorT, type CreatorUiKey } from '@/lib/creator-ui-messages';

const KEYS = ['early', 'middle', 'later', 'recent', 'unknown'] as const;

/** Older English defaults that tributes may still have stored. */
const LEGACY: Record<string, (typeof KEYS)[number]> = {
  'Finding her people': 'middle',
  'All the joy she gave': 'recent',
};

function asLanguage(locale: string): LaunchLanguage {
  return (LAUNCH_LANGUAGES as readonly string[]).includes(locale) ? (locale as LaunchLanguage) : 'en';
}

/** The automatic chapter title for an era, in the tribute's language. */
export function automaticChapterTitle(key: string, locale: string): string {
  const k = (KEYS as readonly string[]).includes(key) ? key : 'unknown';
  return creatorT(asLanguage(locale), `creator.story.chapter.${k}` as CreatorUiKey);
}

/**
 * A chapter title as the family sees it: a title the app wrote itself (in any language)
 * follows the current language; a title the family typed stays exactly as typed.
 */
export function displayChapterTitle(title: string, locale: string): string {
  const legacy = LEGACY[title];
  if (legacy) return automaticChapterTitle(legacy, locale);
  for (const key of KEYS) {
    for (const language of LAUNCH_LANGUAGES) {
      if (automaticChapterTitle(key, language) === title) return automaticChapterTitle(key, locale);
    }
  }
  return title;
}
