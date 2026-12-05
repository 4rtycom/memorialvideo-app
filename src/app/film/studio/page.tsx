import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { AppShell } from '@/components/AppShell';
import { ErrorRecovery } from '@/components/ErrorRecovery';
import { GuidedVariantsPanel } from '@/components/GuidedVariantsPanel';
import { StudioEditor } from '@/components/StudioEditor';
import { creatorT } from '@/lib/creator-ui-messages';
import { shellProject, coverPhotos, forNameLine } from '@/lib/tribute-view';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';
import { loadActiveTribute } from '@/server/session';
import { parseTimelineContract } from '@memorialvideo/contracts';
import { followsFamilySongs } from '@/server/family-film-sync';

export default async function StudioPage() {
  const tribute = await loadActiveTribute();
  const locale = await resolveCreatorLocaleWithTribute(tribute?.locale ?? null);
  const shell = shellProject(tribute, locale);
  const timeline = tribute?.timeline ? parseTimelineContract(tribute.timeline) : null;

  return (
    <AppShell
      brand={shell.brand}
      title={shell.title}
      ownerInitial={shell.ownerInitial}
      locale={locale}
      footerTitle={creatorT(locale, 'creator.studio.footerTitle')}
      footerBody=""
    >
      <PageHeader
        title={creatorT(locale, 'creator.studio.hero')}
        subtitle={forNameLine(tribute, locale)}
        note={creatorT(locale, 'creator.studio.lede')}
        photos={coverPhotos(tribute)}
        initial={tribute?.displayName.slice(0, 1)}
        tone="light"
      />
      <p className="text-[14px] text-[color:var(--muted)] mb-6">
        <Link href="/film/edit" className="underline-offset-2 hover:underline">
          {creatorT(locale, 'creator.film.edit')}
        </Link>
        {' · '}
        {creatorT(locale, 'creator.moreControl')}
      </p>

      {!tribute ? (
        <ErrorRecovery
          label={creatorT(locale, 'creator.studio.emptyLabel')}
          title={creatorT(locale, 'creator.studio.emptyTitle')}
          body={creatorT(locale, 'creator.studio.emptyBody')}
          primaryHref="/setup"
          primaryLabel={creatorT(locale, 'creator.common.beginSetup')}
          tone="success"
        />
      ) : timeline ? (
        <>
          <StudioEditor
            timeline={timeline}
            timelineVersion={tribute.timelineVersion}
            updatedAt={tribute.updatedAt}
            canUndo={Boolean(tribute.timelinePrevious)}
            locale={locale}
            followsSongs={followsFamilySongs(timeline)}
          />
          <GuidedVariantsPanel locale={locale} />
        </>
      ) : (
        <ErrorRecovery
          label={creatorT(locale, 'creator.studio.processingLabel')}
          title={creatorT(locale, 'creator.studio.processingTitle')}
          body={creatorT(locale, 'creator.studio.processingBody')}
          primaryHref="/film/creating"
          primaryLabel={creatorT(locale, 'creator.studio.arrangeCta')}
          secondaryHref="/film/edit"
          secondaryLabel={creatorT(locale, 'creator.studio.tryGuided')}
        />
      )}
    </AppShell>
  );
}
