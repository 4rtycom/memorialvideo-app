import { AppShell } from '@/components/AppShell';
import { PageHeader } from '@/components/PageHeader';
import { ErrorRecovery } from '@/components/ErrorRecovery';
import { StylePicker } from '@/components/StylePicker';
import { creatorT } from '@/lib/creator-ui-messages';
import { shellProject, coverPhotos, forNameLine } from '@/lib/tribute-view';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';
import { loadActiveTribute } from '@/server/session';

export default async function StylesPage() {
  const tribute = await loadActiveTribute();
  const locale = await resolveCreatorLocaleWithTribute(tribute?.locale ?? null);
  const shell = shellProject(tribute, locale);

  return (
    <AppShell
      brand={shell.brand}
      title={shell.title}
      ownerInitial={shell.ownerInitial}
      locale={locale}
      footerTitle={creatorT(locale, 'creator.styles.footerTitle')}
      footerBody={creatorT(locale, 'creator.styles.footerBody')}
    >
      <PageHeader
        title={creatorT(locale, 'creator.styles.hero')}
        subtitle={forNameLine(tribute, locale)}
        note={creatorT(locale, 'creator.styles.lede')}
        photos={coverPhotos(tribute)}
        initial={tribute?.displayName.slice(0, 1)}
        tone="light"
      />

      {tribute ? (
        <StylePicker selectedTheme={tribute.themeKey} locale={locale} />
      ) : (
        <ErrorRecovery
          label={creatorT(locale, 'creator.common.emptyLabel')}
          title={creatorT(locale, 'creator.styles.emptyTitle')}
          body={creatorT(locale, 'creator.styles.emptyBody')}
          primaryHref="/setup"
          primaryLabel={creatorT(locale, 'creator.common.beginSetup')}
          tone="success"
        />
      )}
    </AppShell>
  );
}
