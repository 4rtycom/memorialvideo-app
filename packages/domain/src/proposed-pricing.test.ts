import { PACKAGE_KEYS } from '@memorialvideo/contracts';
import { describe, expect, it } from 'vitest';

import {
  PRICING_OWNER_SIGNOFF,
  PROPOSED_CONSUMER_PLANS,
  approvedPackCheckoutBlock,
  normalizeConsumerPackId,
  proposedPlanById,
  proposedPlansPurchasable,
} from './proposed-pricing';

describe('approved consumer offer', () => {
  it('sells exactly one product at €49 with 20 minutes of film', () => {
    expect(PRICING_OWNER_SIGNOFF.status).toBe('approved');
    expect(PROPOSED_CONSUMER_PLANS).toHaveLength(1);
    const [plan] = PROPOSED_CONSUMER_PLANS;
    expect(plan).toMatchObject({ id: 'life-story', amountEur: 49, filmMinutes: 20, purchasable: true });
    expect(PACKAGE_KEYS).not.toContain(plan!.id);
    expect(approvedPackCheckoutBlock(plan!.id)).toBeNull();
    expect(proposedPlansPurchasable()).toBe(true);
    expect(proposedPlanById('memorial-tribute')).toBeUndefined();
    expect(proposedPlanById('forever-legacy')).toBeUndefined();
    expect(approvedPackCheckoutBlock('ceremony')).toBeNull();
  });

  it('maps ids from the earlier three-pack line-up onto the single product', () => {
    expect(normalizeConsumerPackId('memorial-tribute')).toBe('life-story');
    expect(normalizeConsumerPackId('life-story')).toBe('life-story');
    expect(normalizeConsumerPackId('forever-legacy')).toBe('life-story');
    expect(normalizeConsumerPackId('not-a-plan')).toBeNull();
    expect(normalizeConsumerPackId(undefined)).toBeNull();
  });
});
