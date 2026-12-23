import { GuestContribute } from '@/components/GuestContribute';
import { GuestShell } from '@/components/GuestShell';
import { project } from '@/lib/copy';
import { creatorT } from '@/lib/creator-ui-messages';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';

export default async function GuestLandingPage() {
  const locale = await resolveCreatorLocaleWithTribute(null);
  return (
    <GuestShell
      brand={project.brand}
      meta={creatorT(locale, 'creator.guest.meta')}
      skipLabel={creatorT(locale, 'creator.a11y.skip')}
    >
      <GuestContribute />
    </GuestShell>
  );
}
