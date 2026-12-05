import {
  PROPOSED_CONSUMER_PLANS,
  SINGLE_CONSUMER_PLAN_ID,
  proposedPlanById,
  type ProposedPlan,
  type ProposedPlanId,
} from './proposed-pricing';

/** Film length included in the single €49 product (minutes, inclusive). */
export const PACK_FILM_MINUTE_CAPS = {
  'life-story': 30,
} as const satisfies Record<ProposedPlanId, 30>;

export type PackDurationUpgradeReason = 'within_allowance' | 'over_allowance';

export type PackCheckoutBlock = null | 'film_too_long';

export type PackDurationRecommendation = {
  /** Always the single product. */
  requiredPlanId: ProposedPlanId;
  requiredPlan: ProposedPlan;
  selectedPlanId: ProposedPlanId;
  selectedPlan: ProposedPlan;
  filmDurationSeconds: number;
  filmDurationMinutes: number;
  reason: PackDurationUpgradeReason;
  /** There is no higher tier to move to: always false. Kept for callers. */
  autoUpgraded: false;
  previousPlanId: null;
  /** True when the projected film runs past the included 30 minutes. */
  exceedsTopTierAllowance: boolean;
  /**
   * `film_too_long`: the projected film runs past the 30 minutes included, so it
   * cannot be bought until it is shortened (owner decision 2026-12-04).
   * Missing Stripe secrets are reported by the checkout route as stripe_not_configured.
   */
  checkoutBlock: PackCheckoutBlock;
};

function singlePlan(): ProposedPlan {
  const plan = proposedPlanById(SINGLE_CONSUMER_PLAN_ID);
  if (!plan) {
    throw new Error('single consumer product missing');
  }
  return plan;
}

/** There is one product, whatever the film length. */
export function requiredConsumerPackForDurationSeconds(_durationSeconds: number): ProposedPlanId {
  return SINGLE_CONSUMER_PLAN_ID;
}

export function consumerPackAllowanceSeconds(planId: ProposedPlanId = SINGLE_CONSUMER_PLAN_ID): number {
  return PACK_FILM_MINUTE_CAPS[planId] * 60;
}

export function filmExceedsPackAllowance(
  filmDurationSeconds: number,
  planId: ProposedPlanId = SINGLE_CONSUMER_PLAN_ID,
): boolean {
  return filmDurationSeconds > consumerPackAllowanceSeconds(planId);
}

export function upgradeReasonForDurationSeconds(durationSeconds: number): PackDurationUpgradeReason {
  const seconds = Number.isFinite(durationSeconds) ? Math.max(0, durationSeconds) : 0;
  return filmExceedsPackAllowance(seconds) ? 'over_allowance' : 'within_allowance';
}

/** No higher tier exists. */
export function nextConsumerPack(_planId: ProposedPlanId): ProposedPlanId | null {
  return null;
}

/** Resolve the product for a film. Never charges; blocks purchase of a film over 30:00. */
export function resolvePackForFilmDuration(input: {
  filmDurationSeconds: number;
  /** Ignored: kept so older callers and stored selections keep working. */
  selectedPlanId?: string | null;
}): PackDurationRecommendation {
  const filmDurationSeconds = Number.isFinite(input.filmDurationSeconds)
    ? Math.max(0, input.filmDurationSeconds)
    : 0;
  const plan = singlePlan();
  const reason = upgradeReasonForDurationSeconds(filmDurationSeconds);
  return {
    requiredPlanId: plan.id,
    requiredPlan: plan,
    selectedPlanId: plan.id,
    selectedPlan: plan,
    filmDurationSeconds,
    filmDurationMinutes: filmDurationSeconds / 60,
    reason,
    autoUpgraded: false,
    previousPlanId: null,
    exceedsTopTierAllowance: reason === 'over_allowance',
    checkoutBlock: reason === 'over_allowance' ? 'film_too_long' : null,
  };
}

/** Products for UI (one). */
export function orderedConsumerPacks(): readonly ProposedPlan[] {
  return PROPOSED_CONSUMER_PLANS;
}
