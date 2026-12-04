import { BrandWordmark } from '@/components/BrandWordmark';
import { PrivateWatch } from '@/components/PrivateWatch';
import { creatorT } from '@/lib/creator-ui-messages';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';

export const metadata = { title: 'Watch' };

export default async function WatchPage() {
  const locale = await resolveCreatorLocaleWithTribute(null);
  return (
    <div className="min-h-screen bg-[color:var(--bg)] text-[color:var(--ink)]" lang={locale}>
      <header className="px-6 py-4 border-b border-[color:var(--border)] flex justify-between items-center">
        <BrandWordmark className="brand-wordmark brand-wordmark--mobile" />
        <div className="text-[12px] text-[color:var(--muted)]">{creatorT(locale, 'creator.watch.header')}</div>
      </header>
      <PrivateWatch locale={locale} />
    </div>
  );
}
