'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { LaunchLanguage } from '@memorialvideo/contracts';
import { MEMORIAL_PACK_PACKAGE_KEY, type ProposedPlanId } from '@memorialvideo/domain/client';
import { Button, ErrorState } from '@/components/ui';
import { creatorT } from '@/lib/creator-ui-messages';

function newOrderId(): string {
  return `ord_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

type PanelMode = 'local_fake' | 'stripe' | 'unavailable';

export type PackRecommendationView = {
  selectedPlanId: ProposedPlanId;
  requiredPlanId: ProposedPlanId;
  reason: 'within_allowance' | 'over_ten_minutes' | 'over_twenty_minutes';
  autoUpgraded: boolean;
  previousPlanId: ProposedPlanId | null;
  filmDurationSeconds: number;
  filmClock: string;
  exceedsTopTierAllowance: boolean;
  checkoutBlock: null | 'stripe_not_configured';
  /** What drives the projected length shown before purchase. */
  drivingSource?: 'visual' | 'music' | 'equal' | 'none';
  songCount?: number;
  usedSongDurationEstimate?: boolean;
  visualClock?: string;
  musicClock?: string;
  plans: Array<{
    id: ProposedPlanId;
    displayName: string;
    amountEur: number;
    filmMinutes: number;
  }>;
};

function upgradeExplanation(
  locale: LaunchLanguage,
  recommendation: PackRecommendationView,
): string | null {
  if (!recommendation.autoUpgraded) {
    return null;
  }
  if (
    recommendation.drivingSource === 'music' &&
    (recommendation.songCount ?? 0) >= 2 &&
    recommendation.reason === 'over_ten_minutes'
  ) {
    return creatorT(locale, 'creator.pack.upgradeSongsOver10');
  }
  if (
    recommendation.drivingSource === 'music' &&
    (recommendation.songCount ?? 0) >= 2 &&
    recommendation.reason === 'over_twenty_minutes'
  ) {
    return creatorT(locale, 'creator.pack.upgradeSongsOver20');
  }
  if (recommendation.reason === 'over_twenty_minutes') {
    return creatorT(locale, 'creator.pack.upgradeOver20');
  }
  if (recommendation.reason === 'over_ten_minutes') {
    return creatorT(locale, 'creator.pack.upgradeOver10');
  }
  return null;
}

export function MemorialPackPanel({
  active,
  localFulfillAllowed,
  stripeConfigured,
  locale = 'en',
  projectPublicId,
  packRecommendation = null,
}: {
  active: boolean;
  localFulfillAllowed: boolean;
  stripeConfigured: boolean;
  locale?: LaunchLanguage;
  projectPublicId?: string;
  packRecommendation?: PackRecommendationView | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<ProposedPlanId>(
    packRecommendation?.selectedPlanId ?? 'memorial-tribute',
  );

  const mode: PanelMode = stripeConfigured
    ? 'stripe'
    : localFulfillAllowed
      ? 'local_fake'
      : 'unavailable';

  const explanation = packRecommendation ? upgradeExplanation(locale, packRecommendation) : null;
  const selectedPlan =
    packRecommendation?.plans.find((plan) => plan.id === selectedPlanId) ??
    packRecommendation?.plans.find((plan) => plan.id === packRecommendation.selectedPlanId);

  function fulfillLocal() {
    setError(null);
    setMessage(null);
    setUnavailable(false);
    startTransition(async () => {
      const response = await fetch('/api/checkout/local-fulfill', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(projectPublicId ? { projectPublicId } : {}),
      });
      if (!response.ok) {
        setError(creatorT(locale, 'creator.pack.checkoutFailed'));
        return;
      }
      setMessage(creatorT(locale, 'creator.pack.active'));
      router.refresh();
    });
  }

  function selectPlan(planId: ProposedPlanId) {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const response = await fetch('/api/checkout/select-pack', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ planId, projectPublicId }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        recommendation?: { selectedPlanId?: ProposedPlanId };
      };
      if (!response.ok) {
        setError(creatorT(locale, 'creator.pack.checkoutFailed'));
        return;
      }
      if (body.recommendation?.selectedPlanId) {
        setSelectedPlanId(body.recommendation.selectedPlanId);
      } else {
        setSelectedPlanId(planId);
      }
      router.refresh();
    });
  }

  function startStripeCheckout() {
    setError(null);
    setMessage(null);
    setUnavailable(false);
    startTransition(async () => {
      const origin = window.location.origin;
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orderId: newOrderId(),
          packageKey: MEMORIAL_PACK_PACKAGE_KEY,
          consumerPackId: selectedPlanId,
          projectPublicId,
          successUrl: `${origin}/share?checkout=success`,
          cancelUrl: `${origin}/share?checkout=cancel`,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        checkoutUrl?: string;
        mode?: string;
        useLocalFulfill?: boolean;
        requiredEnv?: string[];
      };
      if (response.status === 503 || body.error === 'stripe_not_configured') {
        setUnavailable(true);
        return;
      }
      if (!response.ok) {
        setError(creatorT(locale, 'creator.pack.checkoutFailed'));
        return;
      }
      if (body.checkoutUrl) {
        window.location.assign(body.checkoutUrl);
        return;
      }
      if (body.useLocalFulfill || body.mode === 'local_fake') {
        fulfillLocal();
        return;
      }
      setError(creatorT(locale, 'creator.pack.checkoutFailed'));
    });
  }

  if (active) {
    return (
      <div className="border-t border-[color:var(--border)] pt-5 mt-5">
        <h3 className="serif text-[23px] m-0 mb-2">
          {selectedPlan?.displayName ?? creatorT(locale, 'creator.pack.fallbackName')}
        </h3>
        <p className="text-[14px] text-[color:var(--muted)] m-0">{creatorT(locale, 'creator.pack.active')}</p>
        {packRecommendation ? (
          <p className="text-[14px] text-[color:var(--muted)] mt-2 mb-0">
            {creatorT(locale, 'creator.pack.projectedLength')}: {packRecommendation.filmClock} ·{' '}
            {creatorT(locale, 'creator.pack.allowance')}: {selectedPlan?.filmMinutes ?? '—'} min
          </p>
        ) : null}
      </div>
    );
  }

  // No payment provider on this host: do not offer plans or prices the visitor cannot buy.
  if (mode === 'unavailable') {
    return (
      <div className="border-t border-[color:var(--border)] pt-5 mt-5" data-testid="pack-unavailable">
        <h3 className="serif text-[23px] m-0 mb-2">
          {creatorT(locale, 'creator.pack.stripeUnavailable')}
        </h3>
        <p className="text-[14px] text-[color:var(--muted)] m-0">
          {creatorT(locale, 'creator.pack.stripeUnavailableBody')}
        </p>
      </div>
    );
  }

  return (
    <div className="border-t border-[color:var(--border)] pt-5 mt-5">
      <h3 className="serif text-[23px] m-0 mb-2">{creatorT(locale, 'creator.pack.chooseTitle')}</h3>
      <p className="text-[14px] text-[color:var(--muted)] mb-4">{creatorT(locale, 'creator.pack.missing')}</p>

      {packRecommendation ? (
        <div className="mb-4">
          <p className="text-[15px] m-0 mb-1" data-testid="pack-projected-length">
            {creatorT(locale, 'creator.pack.projectedLength')}:{' '}
            <strong className="font-medium">{packRecommendation.filmClock}</strong>
          </p>
          <p className="text-[14px] text-[color:var(--muted)] m-0 mb-3">
            {packRecommendation.drivingSource === 'music'
              ? creatorT(locale, 'creator.pack.projectedFromSongs').replace(
                  '{count}',
                  String(packRecommendation.songCount ?? 0),
                )
              : creatorT(locale, 'creator.pack.projectedFromFilm')}
            {packRecommendation.usedSongDurationEstimate
              ? ` ${creatorT(locale, 'creator.pack.projectedEstimateNote')}`
              : ''}
          </p>
          {explanation ? (
            <p className="text-[14px] m-0 mb-3" role="status" data-testid="pack-upgrade-explanation">
              {explanation}
            </p>
          ) : null}
          <p className="text-[14px] text-[color:var(--muted)] m-0 mb-3">
            {creatorT(locale, 'creator.pack.noSilentShorten')}
          </p>
          <div
            className="grid gap-2"
            role="radiogroup"
            aria-label={creatorT(locale, 'creator.pack.chooseTitle')}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
                return;
              }
              const required = packRecommendation.requiredPlanId;
              const requiredIndex = packRecommendation.plans.findIndex((p) => p.id === required);
              const enabled = packRecommendation.plans.filter(
                (plan) => packRecommendation.plans.findIndex((p) => p.id === plan.id) >= requiredIndex,
              );
              if (enabled.length === 0) return;
              const index = Math.max(
                0,
                enabled.findIndex((plan) => plan.id === selectedPlanId),
              );
              const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
              const next = enabled[(index + delta + enabled.length) % enabled.length];
              if (!next) return;
              event.preventDefault();
              selectPlan(next.id);
              document.getElementById(`pack-plan-${next.id}`)?.focus();
            }}
          >
            {packRecommendation.plans.map((plan) => {
              const required = packRecommendation.requiredPlanId;
              const requiredIndex = packRecommendation.plans.findIndex((p) => p.id === required);
              const planIndex = packRecommendation.plans.findIndex((p) => p.id === plan.id);
              const tooLow = planIndex < requiredIndex;
              const selected = selectedPlanId === plan.id;
              return (
                <button
                  key={plan.id}
                  id={`pack-plan-${plan.id}`}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  disabled={pending || tooLow}
                  onClick={() => selectPlan(plan.id)}
                  className={`text-left rounded-[10px] border px-4 py-3 transition ${
                    selected
                      ? 'border-[color:var(--accent)] bg-[color:var(--cinema-panel)]'
                      : 'border-[color:var(--border)] bg-transparent'
                  } ${tooLow ? 'opacity-45' : ''}`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="serif text-[18px]">{plan.displayName}</span>
                    <span className="text-[14px]">€{plan.amountEur}</span>
                  </div>
                  <p className="text-[14px] text-[color:var(--muted)] m-0 mt-1">
                    {creatorT(locale, 'creator.pack.upToMinutes').replace('{minutes}', String(plan.filmMinutes))}
                    {tooLow ? ` · ${creatorT(locale, 'creator.pack.tooShortForFilm')}` : ''}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {mode === 'stripe' ? (
        <Button
          onClick={startStripeCheckout}
          variant="secondary"
          className={pending ? 'opacity-70 btn-block' : 'btn-block'}
        >
          {pending
            ? '…'
            : `${creatorT(locale, 'creator.pack.buyStripe')} · ${selectedPlan?.displayName ?? creatorT(locale, 'creator.pack.fallbackName')} · €${selectedPlan?.amountEur ?? '—'}`}
        </Button>
      ) : null}

      {mode === 'local_fake' ? (
        <Button
          onClick={fulfillLocal}
          variant="secondary"
          className={pending ? 'opacity-70 btn-block' : 'btn-block'}
        >
          {pending ? '…' : `${creatorT(locale, 'creator.pack.activateLocal')}`}
        </Button>
      ) : null}

      {unavailable ? (
        <ErrorState
          title={creatorT(locale, 'creator.pack.stripeUnavailable')}
          body={creatorT(locale, 'creator.pack.stripeUnavailableBody')}
          action={
            <Button
              onClick={() => {
                setUnavailable(false);
                if (stripeConfigured) {
                  startStripeCheckout();
                } else {
                  router.refresh();
                }
              }}
              variant="ghost"
              className="mt-1"
            >
              {creatorT(locale, 'creator.pack.retry')}
            </Button>
          }
        />
      ) : null}

      {mode === 'local_fake' ? (
        <p className="text-[14px] text-[color:var(--muted)] mt-3 mb-0">
          {creatorT(locale, 'creator.pack.localOnlyNote')}
        </p>
      ) : null}

      {message ? (
        <p className="text-[14px] mt-3 mb-0" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <ErrorState
          title={error}
          body={creatorT(locale, 'creator.pack.stripeUnavailableBody')}
          action={
            <Button
              onClick={mode === 'stripe' ? startStripeCheckout : fulfillLocal}
              variant="ghost"
              className="mt-1"
            >
              {creatorT(locale, 'creator.pack.retry')}
            </Button>
          }
        />
      ) : null}
    </div>
  );
}
