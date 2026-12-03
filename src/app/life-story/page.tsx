import { AppShell } from '@/components/AppShell';
import { ErrorRecovery } from '@/components/ErrorRecovery';
import { LifeStoryPanel } from '@/components/LifeStoryPanel';
import { Eyebrow, Hero, Lede } from '@/components/ui';
import { creatorT } from '@/lib/creator-ui-messages';
import { shellProject } from '@/lib/tribute-view';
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
  const nl = locale === 'nl';
  const shell = shellProject(tribute, locale);

  return (
    <AppShell
      brand={shell.brand}
      title={shell.title}
      ownerInitial={shell.ownerInitial}
      locale={locale}
      footerTitle={nl ? 'Maak het in je eigen tempo.' : 'Create it in your own time.'}
      footerBody={nl ? 'Alles wordt tussendoor bewaard.' : 'Everything saves as you go.'}
    >
      <Eyebrow>{nl ? 'EEN VERHAAL DAT ALLEEN HUN LEVEN KAN VERTELLEN' : 'A STORY ONLY THEIR LIFE COULD TELL'}</Eyebrow>
      <Hero>{nl ? 'Een mooi begin krijgt vorm.' : 'A beautiful beginning is taking shape.'}</Hero>
      <Lede>
        {creatorT(locale, 'creator.story.pageLede')}
      </Lede>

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
          title={nl ? 'Nog geen herdenking geopend' : 'No tribute open yet'}
          body={nl ? 'Begin met opzetten en voeg herinneringen toe; daarna stellen we hoofdstukken voor.' : 'Start a tribute and add memories; then chapters can be suggested.'}
          primaryHref="/setup"
          primaryLabel={nl ? 'Beginnen' : 'Begin setup'}
          tone="success"
        />
      )}
    </AppShell>
  );
}
