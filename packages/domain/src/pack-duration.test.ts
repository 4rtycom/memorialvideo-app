import { describe, expect, it } from 'vitest';

import {
  PACK_FILM_MINUTE_CAPS,
  filmExceedsPackAllowance,
  nextConsumerPack,
  orderedConsumerPacks,
  requiredConsumerPackForDurationSeconds,
  resolvePackForFilmDuration,
  upgradeReasonForDurationSeconds,
} from './pack-duration';

describe('single €49 product and film length', () => {
  it('includes 30 minutes of film in the one product', () => {
    expect(PACK_FILM_MINUTE_CAPS).toEqual({ 'life-story': 30 });
    expect(orderedConsumerPacks()).toHaveLength(1);
    expect(nextConsumerPack('life-story')).toBeNull();
  });

  it('always resolves the same product, whatever the length', () => {
    for (const seconds of [0, 9 * 60, 25 * 60, 30 * 60, 45 * 60]) {
      expect(requiredConsumerPackForDurationSeconds(seconds)).toBe('life-story');
      const result = resolvePackForFilmDuration({ filmDurationSeconds: seconds });
      expect(result.selectedPlanId).toBe('life-story');
      expect(result.selectedPlan.amountEur).toBe(49);
      expect(result.autoUpgraded).toBe(false);
      expect(result.previousPlanId).toBeNull();
      expect(result.checkoutBlock).toBe(seconds > 30 * 60 ? 'film_too_long' : null);
    }
  });

  it('blocks purchase of a film past 30:00 without moving it to another price', () => {
    expect(upgradeReasonForDurationSeconds(30 * 60)).toBe('within_allowance');
    expect(upgradeReasonForDurationSeconds(30 * 60 + 1)).toBe('over_allowance');
    expect(filmExceedsPackAllowance(30 * 60)).toBe(false);
    expect(filmExceedsPackAllowance(35 * 60)).toBe(true);
    const long = resolvePackForFilmDuration({ filmDurationSeconds: 31 * 60 });
    expect(long.exceedsTopTierAllowance).toBe(true);
    expect(long.reason).toBe('over_allowance');
    expect(long.selectedPlanId).toBe('life-story');
    expect(long.checkoutBlock).toBe('film_too_long');
    expect(resolvePackForFilmDuration({ filmDurationSeconds: 30 * 60 }).checkoutBlock).toBeNull();
  });

  it('ignores a legacy selection from the earlier three-pack line-up', () => {
    const result = resolvePackForFilmDuration({
      filmDurationSeconds: 3 * 60,
      selectedPlanId: 'forever-legacy',
    });
    expect(result.selectedPlanId).toBe('life-story');
  });
});
