import { AppShell } from '@/components/AppShell';
import { PageHeader } from '@/components/PageHeader';
import { EnhancePanel } from '@/components/EnhancePanel';
import { ErrorRecovery } from '@/components/ErrorRecovery';
import { creatorT } from '@/lib/creator-ui-messages';
import { shellProject, coverPhotos, forNameLine, memoriesMeta } from '@/lib/tribute-view';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';
import { loadActiveTribute } from '@/server/session';

export default async function EnhancePage() {
  const tribute = await loadActiveTribute();
  const locale = await resolveCreatorLocaleWithTribute(tribute?.locale ?? null);
  const shell = shellProject(tribute, locale);
  const memories = (tribute?.memories ?? [])
    .filter((m) => m.ingestStatus === 'READY' && m.purpose !== 'song' && !m.contentType?.startsWith('audio/'))
    .map((m) => ({ id: m.id, title: m.title, imagePath: m.imagePath }));

  return (
    <AppShell brand={shell.brand} title={shell.title} ownerInitial={shell.ownerInitial} locale={locale}>
      <PageHeader
        title={creatorT(locale, 'creator.enhance.hero')}
        subtitle={forNameLine(tribute, locale)}
        meta={memoriesMeta(tribute, locale)}
        note={creatorT(locale, 'creator.enhance.lede')}
        photos={coverPhotos(tribute)}
        initial={tribute?.displayName.slice(0, 1)}
        tone="light"
      />

      {tribute ? (
        <EnhancePanel
          locale={locale}
          memories={memories}
          consentLocal={tribute.enhancementConsentLocal}
          requests={tribute.enhancementRequests}
          hasTimeline={Boolean(tribute.timeline)}
        />
      ) : (
        <ErrorRecovery
          label={creatorT(locale, 'creator.enhance.emptyLabel')}
          title={creatorT(locale, 'creator.enhance.emptyTitle')}
          body={creatorT(locale, 'creator.enhance.emptyBody')}
          primaryHref="/setup"
          primaryLabel={creatorT(locale, 'creator.common.beginSetup')}
          tone="success"
        />
      )}
    </AppShell>
  );
}
