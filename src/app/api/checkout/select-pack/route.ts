import { NextResponse } from 'next/server';
import { z } from 'zod';

import { LEGACY_CONSUMER_PACK_IDS, SINGLE_CONSUMER_PLAN_ID } from '@memorialvideo/domain';

import { allowRequest, clientKey } from '@/server/rate-limit';
import { selectConsumerPack } from '@/server/pack-duration-local';
import { loadActiveTribute } from '@/server/session';

export const runtime = 'nodejs';

const bodySchema = z.object({
  /** Accepts the single product id and the ids of the earlier three-pack line-up. */
  planId: z.enum(LEGACY_CONSUMER_PACK_IDS),
  projectPublicId: z
    .string()
    .regex(/^mv_[a-f0-9]{16}$/i)
    .optional(),
});

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/**
 * Persist the product selection (there is one product). Never starts a charge.
 */
export async function POST(request: Request) {
  if (!allowRequest(`creator-select-pack:${clientKey(request)}`, 20)) {
    return noStore({ error: 'rate_limited', retryable: true }, 429);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return noStore({ error: 'invalid_json' }, 400);
  }
  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return noStore({ error: 'invalid_body' }, 400);
  }

  let publicId = parsed.data.projectPublicId ?? '';
  if (!publicId) {
    const active = await loadActiveTribute();
    publicId = active?.publicId ?? '';
  }
  if (!publicId) {
    return noStore({ error: 'project_required' }, 400);
  }

  const result = await selectConsumerPack(publicId, SINGLE_CONSUMER_PLAN_ID);
  if (!result) {
    return noStore({ error: 'not_found' }, 404);
  }

  return noStore({
    selectedPlanId: result.tribute.selectedConsumerPackId,
    recommendation: result.view.recommendation,
    checkoutBlock: result.view.recommendation.checkoutBlock,
    note: 'Selection stored only — POST /api/checkout to start Stripe Checkout when configured.',
  });
}
