import { NextResponse } from 'next/server';
import { resolvePersistence } from '@/server/persistence';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Lightweight check the save indicator calls on every page: only whether the store is writable.
 * The full launch report stays on /api/health/ready (rate limited, probes the encoder and docker).
 */
export async function GET() {
  const persistence = await resolvePersistence();
  return NextResponse.json(
    { persistenceWritable: persistence.writable },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
