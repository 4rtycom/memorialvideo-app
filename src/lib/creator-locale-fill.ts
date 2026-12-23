import type { LaunchLanguage } from '@memorialvideo/contracts';
import { fillDe } from '@/lib/creator-fill-de';
import { fillEs } from '@/lib/creator-fill-es';
import { fillFr } from '@/lib/creator-fill-fr';
import { fillIt } from '@/lib/creator-fill-it';
import { fillPl } from '@/lib/creator-fill-pl';
import { fillPt } from '@/lib/creator-fill-pt';

/**
 * Draft translations that complete each language's catalog (newer screens: music, studio,
 * versions, readiness, sharing). Keys are written without the `creator.` prefix. They need
 * a native speaker's review, like the other drafts.
 */
const FILLS: Partial<Record<Exclude<LaunchLanguage, 'en' | 'nl'>, Record<string, string>>> = {
  de: fillDe,
  fr: fillFr,
  es: fillEs,
  pt: fillPt,
  it: fillIt,
  pl: fillPl,
};

export function localeFill(language: LaunchLanguage): Record<string, string> {
  const fill = (FILLS as Partial<Record<LaunchLanguage, Record<string, string>>>)[language];
  if (!fill) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(fill)) out[`creator.${key}`] = value;
  return out;
}

export const FILL_LANGUAGES = Object.keys(FILLS) as LaunchLanguage[];
