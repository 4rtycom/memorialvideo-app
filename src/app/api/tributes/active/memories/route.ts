import { NextResponse } from 'next/server';
import { z } from 'zod';
import { memoryView } from '@/server/ingest';
import { loadActiveTribute } from '@/server/session';
import { deleteMediaFile } from '@/server/media-storage';
import { deleteObject, mediaBackend } from '@/server/object-storage';
import { allowRequest } from '@/server/rate-limit';
import { addMemory, advanceIngestJobs, getTribute, MAX_MEMORIES_PER_TRIBUTE, removeMemory } from '@/server/store';

export const runtime = 'nodejs';

const bodySchema = z.object({
  title: z.string().trim().min(1).max(160),
  year: z.string().max(16).optional(),
  // Only bundled sample images; anything else (including `..` segments) is refused.
  imagePath: z
    .string()
    .max(240)
    .regex(/^\/fixtures\/[A-Za-z0-9][A-Za-z0-9._-]*$/)
    .optional(),
  filename: z.string().max(120).optional(),
});

export async function GET(request: Request) {
  const active = await loadActiveTribute();
  if (!active) {
    return NextResponse.json({ error: 'no_active_tribute' }, { status: 404 });
  }
  const url = new URL(request.url);
  const advance = url.searchParams.get('advanceJobs') === '1';
  const result = advance
    ? await advanceIngestJobs(active.publicId)
    : { tribute: await getTribute(active.publicId), advanced: 0 };
  if (!result.tribute) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json({
    tribute: result.tribute,
    advanced: result.advanced,
    memories: result.tribute.memories.map((m) => ({
      ...m,
      ...memoryView({ ingestStatus: m.ingestStatus, failureCode: m.failureCode }),
    })),
  });
}

export async function POST(request: Request) {
  const active = await loadActiveTribute();
  if (!active) {
    return NextResponse.json({ error: 'no_active_tribute' }, { status: 404 });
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

  if (active.memories.length >= MAX_MEMORIES_PER_TRIBUTE) {
    return NextResponse.json({ error: 'memory_limit' }, { status: 409 });
  }
  const memory = await addMemory(active.publicId, parsed.data);
  if (!memory) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const tribute = await getTribute(active.publicId);
  return NextResponse.json(
    {
      memory: {
        ...memory,
        ...memoryView({ ingestStatus: memory.ingestStatus, failureCode: memory.failureCode }),
      },
      tribute,
    },
    { status: 201 },
  );
}

/** Owner removes one memory (and its scenes in the current film). */
export async function DELETE(request: Request) {
  const active = await loadActiveTribute();
  if (!active) {
    return NextResponse.json({ error: 'no_active_tribute' }, { status: 404 });
  }
  if (!allowRequest(`memory-remove:${active.publicId}`, 60)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const memoryId = new URL(request.url).searchParams.get('id') ?? '';
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(memoryId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  const result = await removeMemory(active.publicId, memoryId);
  if (!result.ok) {
    return NextResponse.json({ error: result.reason }, { status: 404 });
  }
  // Remove the stored file too; the daily orphan sweep catches anything this misses.
  await deleteMediaFile(active.publicId, memoryId).catch(() => undefined);
  if (mediaBackend() === 'supabase') {
    await deleteObject(active.publicId, memoryId).catch(() => undefined);
  }
  return NextResponse.json({ removed: memoryId, removedScenes: result.removedScenes });
}
