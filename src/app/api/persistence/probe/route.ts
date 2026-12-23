import { NextResponse } from 'next/server';
import { probePersistenceWrite } from '@/server/persistence';
import { allowRequest, clientKey } from '@/server/rate-limit';

export const runtime = 'nodejs';

/**
 * Gate A / MV-AUD-002 — authenticated operators and readiness checks can prove a real
 * write→read→delete round-trip. Never treat env presence alone as hosted durability.
 */
export async function GET(request: Request) {
  // Public and it writes to the store: keep it from being used to burn storage requests.
  if (!allowRequest(`persistence-probe:${clientKey(request)}`, 6)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const probe = await probePersistenceWrite();
  return NextResponse.json(
    {
      status: probe.ok ? 'ok' : 'failed',
      ...probe,
    },
    { status: probe.ok ? 200 : 503 },
  );
}
