import { LAUNCH_LANGUAGES, type LaunchLanguage } from '@memorialvideo/contracts';

export function asLaunchLanguage(value: string | null | undefined): LaunchLanguage {
  const code = (value ?? '').toLowerCase().slice(0, 2);
  return (LAUNCH_LANGUAGES as readonly string[]).includes(code) ? (code as LaunchLanguage) : 'en';
}

/**
 * Language for pages without a signed-in family (private viewing, sign-in callback):
 * the language cookie when set, otherwise the browser language, otherwise English.
 */
export function viewerLanguage(): LaunchLanguage {
  if (typeof document !== 'undefined') {
    const match = /(?:^|;\s*)mv_creator_locale=([a-z]{2})/.exec(document.cookie);
    if (match) return asLaunchLanguage(match[1]);
  }
  if (typeof navigator !== 'undefined') return asLaunchLanguage(navigator.language);
  return 'en';
}
