import { AppShell } from '@/components/AppShell';
import { memoryLibraryLocales } from '@/components/copy/memory-library-locales';
import { ContributorReviewList } from '@/components/ContributorReviewList';
import { PageHeader } from '@/components/PageHeader';
import { creatorT } from '@/lib/creator-ui-messages';
import { coverPhotos, forNameLine, shellProject } from '@/lib/tribute-view';
import { memoryView } from '@/server/ingest';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';
import { loadActiveTribute } from '@/server/session';

const NL_STATUS: Record<string, string> = {
  ready: 'Klaar voor de film',
  needs_attention: 'Vraagt aandacht',
  error: 'Vraagt aandacht',
  uploading: 'Uploaden',
  processing: 'Wordt voorbereid',
  queued: 'Wacht',
};

export default async function ReviewPage() {
  const tribute = await loadActiveTribute();
  const locale = await resolveCreatorLocaleWithTribute(tribute?.locale ?? null);
  const shell = shellProject(tribute, locale);
  const incoming = (tribute?.memories ?? [])
    .filter((m) => m.source === 'contributor')
    .map((m) => {
      const view = memoryView({ ingestStatus: m.ingestStatus, failureCode: m.failureCode });
      return {
        id: m.id,
        title: m.title,
        imagePath: m.imagePath,
        ready: view.uiStatus === 'ready',
        contributorName: m.contributorName,
        contributorNote: m.contributorNote,
        reviewState: m.reviewState ?? 'pending',
        label:
          locale === 'nl'
            ? (NL_STATUS[view.uiStatus] ?? view.label)
            : (memoryLibraryLocales[locale as keyof typeof memoryLibraryLocales]?.status[view.uiStatus] ?? view.label),
      };
    });
  const pendingCount = incoming.filter((m) => m.reviewState === 'pending').length;

  return (
    <AppShell
      brand={shell.brand}
      title={shell.title}
      ownerInitial={shell.ownerInitial}
      locale={locale}
      footerTitle={creatorT(locale, 'creator.common.privateByDefault')}
      footerBody={creatorT(locale, 'creator.common.onlyInvited')}
    >
      <PageHeader
        title={creatorT(locale, 'creator.review.hero')}
        subtitle={forNameLine(tribute, locale)}
        meta={creatorT(locale, 'creator.review.summary')
          .replace('{pending}', String(pendingCount))
          .replace('{total}', String(incoming.length))}
        note={`${creatorT(locale, 'creator.review.lede')} ${creatorT(locale, 'creator.review.summaryBody')}`}
        photos={coverPhotos(tribute)}
        initial={tribute?.displayName.slice(0, 1)}
      />

      <ContributorReviewList items={incoming} locale={locale} />
      <p className="text-[14px] text-[color:var(--muted)] mt-6">
        {creatorT(locale, 'creator.review.duplicatesNote')}
      </p>
    </AppShell>
  );
}
