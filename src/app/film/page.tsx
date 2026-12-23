import { AppShell } from '@/components/AppShell';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui';
import { FilmFamilyActions } from '@/components/FilmFamilyActions';
import { RemotionCinemaPlayer } from '@/components/RemotionCinemaPlayer';
import { creatorT } from '@/lib/creator-ui-messages';
import { shellProject, coverPhotos } from '@/lib/tribute-view';
import { creatorEnv } from '@/server/env';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';
import { loadActiveTribute } from '@/server/session';
import { chapterLabels, timelineClock } from '@/server/timeline';
import { parseTimelineContract } from '@memorialvideo/contracts';
import { pageTitle } from '@/server/page-title';


export async function generateMetadata() {
  return pageTitle('creator.nav.film');
}

export default async function FilmPage() {
  const tribute = await loadActiveTribute();
  const locale = await resolveCreatorLocaleWithTribute(tribute?.locale ?? null);
  const shell = shellProject(tribute, locale);
  const timeline = tribute?.timeline ? parseTimelineContract(tribute.timeline) : null;
  const chapters = timeline ? chapterLabels(timeline) : [];
  const clock = timeline ? timelineClock(timeline) : null;
  const heroName = tribute
    ? creatorT(locale, 'creator.film.heroWithName').replace('{name}', tribute.displayName)
    : creatorT(locale, 'creator.film.heroFallback');
  const origin = creatorEnv().NEXT_PUBLIC_APP_URL;

  return (
    <AppShell
      cinema
      brand={shell.brand}
      title={shell.title}
      ownerInitial={shell.ownerInitial}
      locale={locale}
      footerTitle={creatorT(locale, 'creator.film.footer')}
      footerBody=""
    >
      <PageHeader
        tone="dark"
        title={heroName}
        meta={
          timeline
            ? creatorT(locale, 'creator.film.ledeReady').replace('{clock}', clock?.totalLabel ?? '')
            : creatorT(locale, 'creator.film.ledeEmpty')
        }
        photos={coverPhotos(tribute, 1)}
        initial={tribute?.displayName.slice(0, 1)}
      />

      <RemotionCinemaPlayer timeline={timeline} origin={origin} emptyText="" />

      <div className="text-[12px] font-bold text-[color:var(--accent)] mb-3">
        {creatorT(locale, 'creator.film.chapters')}
      </div>
      {chapters.length === 0 ? (
        <p className="text-[14px] text-[color:var(--cinema-soft)] m-0">
          {creatorT(locale, 'creator.film.chaptersEmpty')}
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-4">
          {chapters.map((c, i) => (
            <div
              key={c}
              className={`rounded-[9px] min-h-[42px] flex items-center px-4 text-[14px] ${
                i === 0
                  ? 'bg-[color:var(--cinema-panel)]'
                  : 'bg-[color:var(--cinema)] border border-[color:var(--cinema-panel)]'
              }`}
            >
              {c}
            </div>
          ))}
        </div>
      )}

      <section className="film-present on-dark mt-8" aria-labelledby="film-present-title">
        <h2 id="film-present-title" className="serif text-[26px] m-0 mb-2">
          {creatorT(locale, 'creator.film.ceremonyTitle')}
        </h2>
        <p className="m-0 mb-4 text-[15px] text-[color:var(--cinema-soft)] max-w-[60ch]">
          {creatorT(locale, 'creator.ceremony.pageLede')}
        </p>
        <Button href="/ceremony" variant="secondary">
          {creatorT(locale, 'creator.ceremony.pageHero').replace(/\.$/, '')}
        </Button>
      </section>

      <FilmFamilyActions locale={locale} hasTimeline={Boolean(timeline)} />
    </AppShell>
  );
}
