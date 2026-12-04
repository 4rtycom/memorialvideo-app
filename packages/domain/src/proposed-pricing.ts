/**
 * Public consumer offer: ONE product, €49, film up to 30 minutes (owner decision, replaces the earlier
 * three-pack line-up of €29 / €49 / €79 signed off on 2026-10-27).
 * The product keeps the internal id `life-story` so stored selections, order
 * metadata and Stripe webhooks from earlier test data still resolve.
 * It is not a PackageKey entitlement — paid checkout grants the Memorial Pack
 * (`ceremony`) entitlement. Runtime still requires Stripe secrets + one Price ID.
 */
export const PRICING_OWNER_SIGNOFF = {
  date: '2026-12-04',
  owner: 'Glenn',
  status: 'approved',
} as const;

export const PRICING_PROPOSAL_STATUS = 'owner-approved' as const;

/** The single sellable product. */
export type ProposedPlanId = 'life-story';

/** Ids written by the earlier three-pack line-up (stored tributes, Stripe metadata). */
export const LEGACY_CONSUMER_PACK_IDS = ['memorial-tribute', 'life-story', 'forever-legacy'] as const;
export type LegacyConsumerPackId = (typeof LEGACY_CONSUMER_PACK_IDS)[number];

export const SINGLE_CONSUMER_PLAN_ID: ProposedPlanId = 'life-story';

export type ProposedPlan = {
  id: ProposedPlanId;
  amountEur: 49;
  /** Film length included in the price (minutes). */
  filmMinutes: 30;
  displayName: string;
  recommended: boolean;
  /** Code path supports purchase; live charge still needs Stripe env (XB-005). */
  purchasable: true;
};

export const PROPOSED_CONSUMER_PLANS: readonly ProposedPlan[] = [
  {
    id: 'life-story',
    amountEur: 49,
    filmMinutes: 30,
    displayName: 'Memorialvideo',
    recommended: true,
    purchasable: true,
  },
];

/** Map any current or legacy pack id to the single product; null for anything else. */
export function normalizeConsumerPackId(value: unknown): ProposedPlanId | null {
  return typeof value === 'string' && (LEGACY_CONSUMER_PACK_IDS as readonly string[]).includes(value)
    ? SINGLE_CONSUMER_PLAN_ID
    : null;
}

export function proposedPlanById(id: string): ProposedPlan | undefined {
  return PROPOSED_CONSUMER_PLANS.find((plan) => plan.id === id);
}

/** True when the product is modeled as purchasable in domain (runtime Stripe env separate). */
export function proposedPlansPurchasable(): boolean {
  return PROPOSED_CONSUMER_PLANS.some((plan) => plan.purchasable);
}

/**
 * Artificial `stripe_not_wired` block removed (MV-AUD-001 / Gate A).
 * Missing Stripe secrets surface as `stripe_not_configured` at the checkout route.
 */
export function approvedPackCheckoutBlock(_packageKey: string): null {
  return null;
}
