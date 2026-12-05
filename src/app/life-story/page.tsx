import { AppShell } from '@/components/AppShell';
import { PageHeader } from '@/components/PageHeader';
import { ErrorRecovery } from '@/components/ErrorRecovery';
import { LifeStoryPanel } from '@/components/LifeStoryPanel';
import { creatorT } from '@/lib/creator-ui-messages';
import { shellProject, coverPhotos, forNameLine } from '@/lib/tribute-view';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';
import { loadActiveTribute } from '@/server/session';
import { ensureStoryChapters } from '@/server/store';
import { pageTitle } from '@/server/page-title';


export async function generateMetadata() {
  return pageTitle('creator.nav.lifeStory');
}

export default async function LifeStoryPage() {
  const active = await loadActiveTribute();
  const tribute = active ? (await ensureStoryChapters(active.publicId)) ?? active : null;
  const locale = await resolveCreatorLocaleWithTribute(tribute?.locale ?? null);
  const shell = shellProject(tribute, locale);

  return (
    <AppShell
      brand={shell.brand}
      title={shell.title}
      ownerInitial={shell.ownerInitial}
      locale={locale}
      footerTitle={creatorT(locale, 'creator.lifeStory.footerTitle')}
      footerBody={creatorT(locale, 'creator.lifeStory.footerBody')}
    >
      <PageHeader
        title={creatorT(locale, 'creator.lifeStory.hero')}
        subtitle={forNameLine(tribute, locale)}
        note={creatorT(locale, 'creator.story.pageLede')}
        photos={coverPhotos(tribute)}
        initial={tribute?.displayName.slice(0, 1)}
      />

      {tribute ? (
        <LifeStoryPanel
          chapters={tribute.storyChapters}
          memories={tribute.memories.map((m) => ({
            id: m.id,
            title: m.title,
            imagePath: m.imagePath,
            year: m.year,
          }))}
          displayName={tribute.displayName}
          locale={locale}
        />
      ) : (
        <ErrorRecovery
          label={creatorT(locale, 'creator.common.emptyLabel')}
          title={creatorT(locale, 'creator.lifeStory.emptyTitle')}
          body={creatorT(locale, 'creator.lifeStory.emptyBody')}
          primaryHref="/setup"
          primaryLabel={creatorT(locale, 'creator.lifeStory.emptyCta')}
          tone="success"
        />
      )}
    </AppShell>
  );
}
