import { NextResponse } from 'next/server';
import { isProjectPublicId } from '@memorialvideo/domain';
import { readAccountSession, withRequestOwner } from '@/server/account-session';
import { creatorEnv } from '@/server/env';
import { readMediaFile } from '@/server/media-storage';
import { createSignedReadUrl, mediaBackend } from '@/server/object-storage';
import { readActiveTributeId } from '@/server/session';
import { getTribute } from '@/server/store';

export const runtime = 'nodejs';

type Params = { params: Promise<{ tributeId: string; assetId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { tributeId, assetId } = await params;
  if (!isProjectPublicId(tributeId) || !assetId.startsWith('mem_')) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const accountId = await readAccountSession();
  if (!accountId && creatorEnv().APP_ENV !== 'local') {
    return NextResponse.json({ error: 'auth_required' }, { status: 401 });
  }
  if (accountId) {
    const owned = await withRequestOwner(() => getTribute(tributeId));
    if (!owned) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
  }
  const active = await readActiveTributeId();
  if (active !== tributeId) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  // A removed memory must not stay reachable through its old address.
  const tribute = await withRequestOwner(() => getTribute(tributeId));
  if (!tribute || !tribute.memories.some((memory) => memory.id === assetId)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (mediaBackend() === 'supabase') {
    // Big videos cannot pass through a serverless response; hand the browser a short-lived link.
    const signed = await createSignedReadUrl(tributeId, assetId);
    if (!signed) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
    return new NextResponse(null, {
      status: 307,
      headers: { Location: signed, 'Cache-Control': 'private, no-store' },
    });
  }
  const media = await readMediaFile(tributeId, assetId);
  if (!media) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(media.bytes), {
    status: 200,
    headers: {
      'Content-Type': media.contentType,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
