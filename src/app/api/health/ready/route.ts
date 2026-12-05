import { mediaBackend } from '@/server/object-storage';
import { NextResponse } from 'next/server';
import { checkoutProviderMode } from '@memorialvideo/domain';
import { publicSupabaseConfig } from '@/lib/supabase/env';
import { isEmailConfigured } from '@/server/email';
import { creatorEnv } from '@/server/env';
import { detectLocalEncoder } from '@/server/local-encode';
import { isDatabasePersistenceConfigured, resolvePersistence } from '@/server/persistence';
import { resolveShareTokenPepper } from '@/server/share-pepper';
import { allowRequest, clientKey } from '@/server/rate-limit';
import { isStripeMemorialPackConfigured } from '@/server/stripe-checkout';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  if (!allowRequest(`health-ready:${clientKey(request)}`, 30)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const env = creatorEnv();
  const stripeConfigured = isStripeMemorialPackConfigured(env);
  const mode = checkoutProviderMode({
    appEnv: env.APP_ENV,
    hasStripeSecret: stripeConfigured,
  });
  const supabase = publicSupabaseConfig();
  const persistence = await resolvePersistence();
  let dockerAvailable = false;
  // Vitest: skip docker daemon probe — `docker info` can hang ~timeout on CI runners
  // without a daemon and push unit tests over the default 5s budget.
  if (process.env.VITEST !== 'true') {
    try {
      const { execFile } = await import('node:child_process');
      const { promisify } = await import('node:util');
      const execFileAsync = promisify(execFile);
      await execFileAsync('docker', ['info'], { timeout: 1500 });
      dockerAvailable = true;
    } catch {
      dockerAvailable = false;
    }
  }
  const encoder = await detectLocalEncoder();
  const databaseConfigured = Boolean(supabase) || isDatabasePersistenceConfigured(env);

  const blockers = {
    xb005_stripe: !stripeConfigured,
    xb012_docker_supabase:
      !dockerAvailable || !supabase || persistence.xb012Persistence || !persistence.writable,
    /** Hosted media storage is missing: uploads cannot survive on a read-only host. */
    mediaStorage: env.APP_ENV !== 'local' && mediaBackend(env) !== 'supabase',
    /** Hosted uploads need NEXT_PUBLIC_SUPABASE_ANON_KEY (+ URL) so the browser can send the apikey header. */
    uploadsAnonKey: env.APP_ENV !== 'local' && mediaBackend(env) === 'supabase' && !supabase,
    /** Invite, share, reset and checkout links would point at a developer machine. */
    appUrl: env.APP_ENV !== 'local' && /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(env.NEXT_PUBLIC_APP_URL),
    /** Password reset mails cannot be sent. */
    email: env.APP_ENV === 'production' && !isEmailConfigured(env),
    /** Share and invite tokens cannot be hashed safely. */
    shareTokenPepper: env.APP_ENV !== 'local' && !resolveShareTokenPepper(env),
    persistence: !persistence.writable,
    xb011_deploy: true,
  };
  /**
   * Launch blockers that decide `status`. Docker (xb012) and the manual deploy gate (xb011) are
   * informational: a hosted Vercel build never has Docker.
   */
  const launchBlocked =
    blockers.xb005_stripe ||
    blockers.mediaStorage ||
    blockers.uploadsAnonKey ||
    blockers.appUrl ||
    blockers.email ||
    blockers.shareTokenPepper ||
    blockers.persistence;

  return NextResponse.json({
    status: launchBlocked ? 'not_ready' : 'ready',
    app: 'creator',
    appEnv: env.APP_ENV,
    checkoutProviderMode: mode,
    stripeConfigured,
    signInConfigured: Boolean(supabase),
    emailConfigured: isEmailConfigured(env),
    databaseConfigured,
    supabaseStorageTus: false,
    /** 'supabase' = private bucket with signed uploads; 'local' = files on this machine's disk. */
    mediaBackend: mediaBackend(env),
    localTus: persistence.kind === 'local_file',
    shareTokenPepper: Boolean(resolveShareTokenPepper(env)),
    dockerAvailable,
    renderEncoderAvailable: encoder.available,
    renderEncoderKind: encoder.kind,
    remotionOptIn: encoder.remotionOptIn,
    persistence: persistence.kind,
    persistenceWritable: persistence.writable,
    /** Use GET /api/persistence/probe for a real write→read→delete ack (MV-AUD-002). */
    persistenceProbePath: '/api/persistence/probe',
    blockers,
  });
}
