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
  const nl = locale === 'nl';
  switch (ui) {
    case 'saving':
      return nl ? 'Opslaan…' : 'Saving…';
    case 'saved':
      return nl ? 'Opgeslagen' : 'Saved';
    case 'conflict':
      return nl
        ? 'Iemand anders heeft de film intussen aangepast. Ververs de pagina om verder te gaan.'
        : 'Someone else changed the film meanwhile. Refresh the page to continue.';
    case 'failed':
      return nl ? 'Opslaan is niet gelukt. De vorige versie is veilig.' : 'Could not save. The previous version is safe.';
    case 'offline':
      return nl ? 'Geen verbinding. Wijzigingen zijn niet opgeslagen.' : 'You are offline. Changes are not saved.';
    default:
      return nl ? 'Alles is opgeslagen' : 'All changes saved';
  }
}
