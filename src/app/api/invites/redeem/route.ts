import { NextResponse } from 'next/server';
import { z } from 'zod';
import { cookies } from 'next/headers';
import { redeemInviteToken, resolveGuestContext } from '@/server/invites';
import { allowRequest, clientKey } from '@/server/rate-limit';
import { guestSessionCookieName } from '@/server/store';

export const runtime = 'nodejs';

const bodySchema = z.object({
  token: z.string().trim().min(16).max(200),
});

export async function POST(request: Request) {
  if (!allowRequest(`invite-redeem:${clientKey(request)}`, 20)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }
  const result = await redeemInviteToken(parsed.data.token);
  if (!result.ok) {
    const status =
      result.reason === 'not_found'
        ? 404
        : result.reason === 'unavailable'
          ? 503
          : 409;
    return NextResponse.json({ error: result.reason }, { status });
  }

  const response = NextResponse.json({
    displayName: result.guest.displayName,
    years: result.guest.years,
    expiresAt: result.guest.expiresAt,
    scope: result.guest.scope,
  });
  response.cookies.set(guestSessionCookieName(), result.guest.sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
  return response;
}

/**
 * Resume an existing guest session (after a refresh or going back): the token was removed from the
 * address bar on first open, but the guest cookie is still valid.
 */
export async function GET() {
  const sessionId = (await cookies()).get(guestSessionCookieName())?.value ?? '';
  if (!sessionId) {
    return NextResponse.json({ error: 'no_session' }, { status: 404 });
  }
  const context = await resolveGuestContext(sessionId);
  if (!context.ok) {
    return NextResponse.json({ error: context.reason }, { status: context.reason === 'not_found' ? 404 : 409 });
  }
  const years = [context.tribute.bornLabel, context.tribute.rememberedLabel].filter(Boolean).join(' – ');
  return NextResponse.json({
    displayName: context.tribute.displayName,
    years,
    expiresAt: context.invite.expiresAt,
    scope: context.invite.scope,
  });
}
