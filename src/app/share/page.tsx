import { DEFAULT_FPS, formatTimelineClock, secondsToFrames } from '@memorialvideo/contracts';
import { PageHeader } from '@/components/PageHeader';
import { musicDirectorServiceSongOrder } from '@memorialvideo/domain';
import { AppShell } from '@/components/AppShell';
import { CeremonyChecklistPanel } from '@/components/CeremonyChecklistPanel';
import { CeremonyOperatorPlayer } from '@/components/CeremonyOperatorPlayer';
import { CeremonyReadinessPanel } from '@/components/CeremonyReadinessPanel';
import { ErrorRecovery } from '@/components/ErrorRecovery';
import { MemorialPackPanel, type PackRecommendationView } from '@/components/MemorialPackPanel';
import { RenderJobPanel } from '@/components/RenderJobPanel';
import { ShareDownloadPanel } from '@/components/ShareDownloadPanel';
import { Button } from '@/components/ui';
import { creatorT } from '@/lib/creator-ui-messages';
import { mediaBackend } from '@/server/object-storage';
import { shellProject, coverPhotos, forNameLine } from '@/lib/tribute-view';
import { planCeremonyPackWithReadiness } from '@/server/ceremony-pack-local';
import { creatorEnv, isLocalCreatorEnv } from '@/server/env';
import { resolveCreatorLocaleWithTribute } from '@/server/locale';
import { syncConsumerPackForFilmDuration } from '@/server/pack-duration-local';
import { planDownloadFromJobs, summarizeRenderJobs } from '@/server/render';
import { loadActiveTribute } from '@/server/session';
import { summarizeShareList } from '@/server/share-list';
import { entitlementView } from '@/server/store';
import { isStripeMemorialPackConfigured } from '@/server/stripe-checkout';
import { parseTimelineContract } from '@memorialvideo/contracts';
import { pageTitle } from '@/server/page-title';


export async function generateMetadata() {
  return pageTitle('creator.nav.share');
}

export default async function SharePage() {
  const active = await loadActiveTribute();
  const synced = active ? await syncConsumerPackForFilmDuration(active.publicId) : null;
  const tribute = synced?.tribute ?? active;
  const locale = await resolveCreatorLocaleWithTribute(tribute?.locale ?? null);
  const shell = shellProject(tribute, locale);
  const entitlement = entitlementView(tribute);
  const localFulfillAllowed = isLocalCreatorEnv();
  const stripeConfigured = isStripeMemorialPackConfigured();
  const download = planDownloadFromJobs(tribute);
  const ceremonyPack = await planCeremonyPackWithReadiness(tribute);
  const shares = tribute ? summarizeShareList(tribute) : [];
  const jobs = tribute ? summarizeRenderJobs(tribute) : [];
  const watchPath = tribute
    ? `Private link for ${tribute.displayName}`
    : 'Create a tribute to share a private screening';
  const timeline = tribute?.timeline ? parseTimelineContract(tribute.timeline) : null;
  const speechPauses = tribute?.musicDirectorPlan?.speechPauses ?? [];
  const serviceSongOrder = musicDirectorServiceSongOrder(tribute?.musicDirectorPlan);
  const origin = creatorEnv().NEXT_PUBLIC_APP_URL;
  const packRecommendation: PackRecommendationView | null = synced
    ? {
        selectedPlanId: synced.view.recommendation.selectedPlanId,
        requiredPlanId: synced.view.recommendation.requiredPlanId,
        reason: synced.view.recommendation.reason,
        autoUpgraded: synced.view.recommendation.autoUpgraded,
        previousPlanId: synced.view.recommendation.previousPlanId,
        filmDurationSeconds: synced.view.recommendation.filmDurationSeconds,
        filmClock: formatTimelineClock(
          secondsToFrames(synced.view.recommendation.filmDurationSeconds, DEFAULT_FPS),
          DEFAULT_FPS,
        ),
        exceedsTopTierAllowance: synced.view.recommendation.exceedsTopTierAllowance,
        checkoutBlock: synced.view.recommendation.checkoutBlock ?? null,
        drivingSource: synced.view.projection.drivingSource,
        songCount: synced.view.projection.songCount,
        usedSongDurationEstimate: synced.view.projection.usedSongDurationEstimate,
        visualClock: formatTimelineClock(
          secondsToFrames(synced.view.projection.visualDurationSeconds, DEFAULT_FPS),
          DEFAULT_FPS,
        ),
        musicClock: formatTimelineClock(
          secondsToFrames(synced.view.projection.musicDurationSeconds, DEFAULT_FPS),
          DEFAULT_FPS,
        ),
        plans: synced.view.plans.map((plan) => ({
          id: plan.id,
          displayName: plan.displayName,
          amountEur: plan.amountEur,
          filmMinutes: plan.filmMinutes,
        })),
      }
    : null;

  return (
    <AppShell
      brand={shell.brand}
      title={shell.title}
      ownerInitial={shell.ownerInitial}
      locale={locale}
      footerTitle={creatorT(locale, 'creator.shareDl.footerTitle')}
      footerBody=""
    >
      <PageHeader
        title={creatorT(locale, 'creator.share.hero')}
        subtitle={forNameLine(tribute, locale)}
        note={creatorT(locale, 'creator.share.lede')}
        photos={coverPhotos(tribute)}
        initial={tribute?.displayName.slice(0, 1)}
        tone="light"
      />

      {tribute ? (
        <>
          <CeremonyReadinessPanel locale={locale} />
          <ShareDownloadPanel
            entitlementActive={entitlement.active}
            download={download}
            ceremonyPack={ceremonyPack}
            initialShares={shares}
            watchPathPlaceholder={watchPath}
            locale={locale}
          />
          <div className="card !p-7 mt-5">
            <CeremonyChecklistPanel initial={tribute.ceremonyChecklist} locale={locale} />
          </div>
          <CeremonyOperatorPlayer
            timeline={timeline}
            origin={origin}
            speechPauses={speechPauses}
          serviceSongOrder={serviceSongOrder}
            locale={locale}
          />
          <div className="mb-5">
            <Button href="/ceremony" variant="secondary">
              {creatorT(locale, 'creator.film.ceremonyTitle')}
            </Button>
          </div>
          <MemorialPackPanel
            active={entitlement.active}
            localFulfillAllowed={localFulfillAllowed}
            stripeConfigured={stripeConfigured}
            projectPublicId={tribute.publicId}
            locale={locale}
            packRecommendation={packRecommendation}
          />
          <div className="mt-5">
            <RenderJobPanel initialJobs={jobs} hosted={mediaBackend() === 'supabase' || !isLocalCreatorEnv()} locale={locale} />
          </div>
        </>
      ) : (
        <ErrorRecovery
          label={creatorT(locale, 'creator.common.emptyLabel')}
          title={creatorT(locale, 'creator.share.emptyTitle')}
          body={creatorT(locale, 'creator.share.emptyBody')}
          primaryHref="/setup"
          primaryLabel={creatorT(locale, 'creator.common.beginSetup')}
          secondaryHref="/workspace"
          secondaryLabel={creatorT(locale, 'creator.home.openWorkspace')}
          tone="success"
        />
      )}
      {!tribute ? null : !entitlement.active ? (
        <p className="text-[14px] text-[color:var(--muted)] mt-4">
          <Button href="/share" variant="ghost">
            Refresh after Memorial Pack
          </Button>
        </p>
      ) : null}
    </AppShell>
  );
}
