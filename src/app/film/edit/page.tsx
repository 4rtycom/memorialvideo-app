import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { AppShell } from '@/components/AppShell';
import { ErrorRecovery } from '@/components/ErrorRecovery';
import { GuidedEditor } from '@/components/GuidedEditor';
import { GuidedVariantsPanel } from '@/components/GuidedVariantsPanel';
import { MoreControlDisclosure } from '@/components/MoreControlDisclosure';
import { ADVANCED_STUDIO_HREF } from '@/lib/advanced-control';
import { creatorT } from '@/lib/creator-ui-messages';
import { shellProject, coverPhotos, forNameLine } from '@/lib/tribute-view';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';
import { loadActiveTribute } from '@/server/session';
import { parseTimelineContract } from '@memorialvideo/contracts';

export default async function EditPage() {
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
      footerTitle={creatorT(locale, 'creator.edit.footerTitle')}
      footerBody=""
    >
      <PageHeader
        title={creatorT(locale, 'creator.edit.hero')}
        subtitle={forNameLine(tribute, locale)}
        note={creatorT(locale, 'creator.edit.lede')}
        photos={coverPhotos(tribute)}
        initial={tribute?.displayName.slice(0, 1)}
        tone="light"
      />

      {!tribute ? (
        <ErrorRecovery
          label={creatorT(locale, 'creator.edit.emptyLabel')}
          title={creatorT(locale, 'creator.edit.emptyTitle')}
          body={creatorT(locale, 'creator.edit.emptyBody')}
          primaryHref="/setup"
          primaryLabel={creatorT(locale, 'creator.common.beginSetup')}
          tone="success"
        />
      ) : timeline ? (
        <>
          <GuidedEditor
            timeline={timeline}
            timelineVersion={tribute.timelineVersion}
            updatedAt={tribute.updatedAt}
            canUndo={Boolean(tribute.timelinePrevious)}
            locale={locale}
          />
          <section className="card !p-6 mt-6 flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-[60ch]">
              <h2 className="serif text-[26px] m-0 mb-1">{creatorT(locale, 'creator.edit.musicTitle')}</h2>
              <p className="m-0 text-[15px] text-[color:var(--muted)]">{creatorT(locale, 'creator.edit.musicBody')}</p>
            </div>
            <Link className="btn btn-secondary" href="/music">
              {creatorT(locale, 'creator.edit.musicCta')}
            </Link>
          </section>
          <MoreControlDisclosure locale={locale} className="mt-6">
            <div className="flex flex-wrap gap-3 mb-4">
              <Link className="btn btn-secondary" href={ADVANCED_STUDIO_HREF}>
                {creatorT(locale, 'creator.film.studio')}
              </Link>
            </div>
            <GuidedVariantsPanel locale={locale} />
          </MoreControlDisclosure>
        </>
      ) : (
        <ErrorRecovery
          label={creatorT(locale, 'creator.edit.processingLabel')}
          title={creatorT(locale, 'creator.edit.processingTitle')}
          body={creatorT(locale, 'creator.edit.processingBody')}
          primaryHref="/film/creating"
          primaryLabel={creatorT(locale, 'creator.edit.arrangeCta')}
          secondaryHref="/memories"
          secondaryLabel={creatorT(locale, 'creator.edit.addMemories')}
        />
      )}
    </AppShell>
  );
}
