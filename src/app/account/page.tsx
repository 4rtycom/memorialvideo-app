import { AccountPanel } from '@/components/AccountPanel';
import { AppShell } from '@/components/AppShell';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui';
import { creatorT } from '@/lib/creator-ui-messages';
import { AuthRequiredError, readAccountSession, withRequestOwner } from '@/server/account-session';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';
import { loadActiveTribute, readActiveTributeId } from '@/server/session';
import { listTributeSummaries } from '@/server/store';

export const metadata = { title: 'Account' };

export default async function AccountPage() {
  const signedIn = Boolean(await readAccountSession());
  const tribute = await loadActiveTribute();
  const locale = await resolveCreatorLocaleWithTribute(tribute?.locale ?? null);
  const activeId = await readActiveTributeId();
  let tributes: Awaited<ReturnType<typeof listTributeSummaries>> = [];
  try {
    tributes = await withRequestOwner(() => listTributeSummaries());
  } catch (error) {
    if (!(error instanceof AuthRequiredError)) {
      throw error;
    }
  }
  const rows = tributes.map((t) => ({
    ...t,
    isActive: t.publicId === activeId,
  }));

  return (
    <AppShell
      brand="memorialvideo"
      title={creatorT(locale, 'creator.account.title')}
      ownerInitial={tribute?.ownerInitial ?? 'Y'}
      locale={locale}
      footerTitle={creatorT(locale, 'creator.account.footer')}
      footerBody=""
    >
      <PageHeader
        title={creatorT(locale, 'creator.account.hero')}
        note={creatorT(locale, 'creator.account.lede')}
        initial="✦"
      />
      <div className="mb-6">
        {signedIn ? (
          <form action="/api/auth/sign-out" method="post">
            <Button type="submit" variant="secondary">
              {creatorT(locale, 'creator.account.signOut')}
            </Button>
          </form>
        ) : (
          <div className="grid gap-3">
            <p className="m-0 text-[15px] text-[color:var(--muted)]">
              {creatorT(locale, 'creator.account.signInHint')}
            </p>
            <div>
              <Button href="/sign-in">{creatorT(locale, 'creator.account.signIn')}</Button>
            </div>
          </div>
        )}
      </div>
      <AccountPanel initialTributes={rows} locale={locale} />
    </AppShell>
  );
}
