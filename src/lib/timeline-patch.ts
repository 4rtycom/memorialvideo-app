import { LAUNCH_LANGUAGES, type LaunchLanguage } from '@memorialvideo/contracts';
import { creatorT } from '@/lib/creator-ui-messages';
import { mapAutosaveHttpToUi, type AutosaveUiState } from '@memorialvideo/domain/client';
import {
  clearShellSaveRetry,
  reportShellSaveFromAutosave,
  setShellSaveRetry,
} from '@/lib/shell-save-status';

export type TimelinePatchResult =
  | {
      ok: true;
      timelineVersion: number;
      updatedAt: string;
      canUndo?: boolean;
      ui: AutosaveUiState;
    }
  | {
      ok: false;
      error: string;
      timelineVersion?: number;
      updatedAt?: string;
      ui: AutosaveUiState;
    };

export async function patchTimeline(
  body: Record<string, unknown>,
): Promise<TimelinePatchResult> {
  // Safe retry replays the same payload — never invents a newer write.
  setShellSaveRetry(() => {
    void patchTimeline(body);
  });
  reportShellSaveFromAutosave('saving');
  try {
    const response = await fetch('/api/tributes/active/timeline', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
      timelineVersion?: number;
      updatedAt?: string;
      canUndo?: boolean;
    };
    const ui = mapAutosaveHttpToUi({ ok: response.ok, status: response.status });
    reportShellSaveFromAutosave(ui);
    if (!response.ok) {
      return {
        ok: false,
        error: payload.error ?? `http_${response.status}`,
        timelineVersion: payload.timelineVersion,
        updatedAt: payload.updatedAt,
        ui,
      };
    }
    clearShellSaveRetry();
    return {
      ok: true,
      timelineVersion: payload.timelineVersion ?? Number(body.expectedVersion) + 1,
      updatedAt: payload.updatedAt ?? new Date().toISOString(),
      canUndo: payload.canUndo,
      ui,
    };
  } catch {
    reportShellSaveFromAutosave('offline');
    return { ok: false, error: 'network', ui: 'offline' };
  }
}

export function autosaveLabel(ui: AutosaveUiState, locale: string = 'en'): string {
  const language = (LAUNCH_LANGUAGES as readonly string[]).includes(locale) ? (locale as LaunchLanguage) : 'en';
  const key =
    ui === 'saving' || ui === 'saved' || ui === 'conflict' || ui === 'failed' || ui === 'offline'
      ? (`creator.autosave.${ui}` as const)
      : 'creator.autosave.idle';
  return creatorT(language, key);
}
