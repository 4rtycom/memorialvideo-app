'use client';

import Image from 'next/image';
import { displayChapterTitle } from '@/lib/story-chapters';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { LaunchLanguage } from '@memorialvideo/contracts';
import { Button, Card } from '@/components/ui';
import { creatorT } from '@/lib/creator-ui-messages';

type Chapter = {
  id: string;
  title: string;
  yearHint: string;
  memoryIds: string[];
};

type Memory = {
  id: string;
  title: string;
  imagePath: string;
  year: string;
};

export function LifeStoryPanel({
  chapters,
  memories,
  displayName,
  locale,
}: {
  chapters: Chapter[];
  memories: Memory[];
  displayName: string;
  locale: LaunchLanguage;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(() =>
    chapters.map((c) => ({ ...c, title: displayChapterTitle(c.title, locale) })),
  );
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const byId = new Map(memories.map((m) => [m.id, m]));

  function rename(id: string, title: string) {
    setRows((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
  }

  function save() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const response = await fetch('/api/tributes/active', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ storyChapters: rows }),
      });
      if (!response.ok) {
        setError(creatorT(locale, 'creator.story.saveFailed'));
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return (
      <Card soft className="!p-7">
        <h3 className="serif text-[28px] m-0 mb-2">{creatorT(locale, 'creator.story.emptyTitle')}</h3>
        <p className="text-[color:var(--muted)] mb-4">{creatorT(locale, 'creator.story.emptyBody')}</p>
        <Button href="/memories">{creatorT(locale, 'creator.story.addMemories')}</Button>
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1.8fr_0.85fr]">
      <Card className="!p-7">
        <h2 className="serif text-[32px] m-0 mb-2">{creatorT(locale, 'creator.story.suggested')}</h2>
        <p className="text-[color:var(--muted)] mb-5">
          {creatorT(locale, 'creator.story.derived').replace('{name}', displayName)}
        </p>
        <div className="grid gap-3">
          {rows.map((c) => {
            const first = byId.get(c.memoryIds[0] ?? '');
            return (
              <div key={c.id} className="chapter-row">
                <div className="relative h-[71px] rounded-[11px] overflow-hidden">
                  <Image
                    src={first?.imagePath ?? '/fixtures/memory-a.png'}
                    alt=""
                    fill
                    className="object-cover"
                    sizes="93px"
                  />
                </div>
                <div>
                  <div className="text-[12px] font-bold text-[color:var(--accent)]">{c.id}</div>
                  <input
                    aria-label={creatorT(locale, 'creator.story.chapterTitleAria').replace('{n}', c.id)}
                    className="field !min-h-[40px] !px-0 !bg-transparent serif text-[22px]"
                    value={c.title}
                    onChange={(e) => rename(c.id, e.target.value)}
                    maxLength={120}
                  />
                  <div className="text-[14px] text-[color:var(--muted)]">
                    {c.memoryIds.length === 1
                      ? creatorT(locale, 'creator.header.memoriesOne')
                      : creatorT(locale, 'creator.header.memories').replace('{count}', String(c.memoryIds.length))}
                    {c.yearHint ? ` · ${creatorT(locale, 'creator.story.fromYear').replace('{year}', c.yearHint)}` : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <Button className="mt-5" disabled={pending} onClick={save}>
          {creatorT(locale, 'creator.story.save')}
        </Button>
        {error ? (
          <p className="text-[14px] text-[color:var(--accent)] mt-3" role="alert">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p className="text-[14px] text-[color:var(--muted)] mt-3">{creatorT(locale, 'creator.story.saved')}</p>
        ) : null}
      </Card>
      <Card soft className="!p-6">
        <h3 className="serif text-[29px] m-0 mb-3">{creatorT(locale, 'creator.story.intelligenceTitle')}</h3>
        <p className="text-[color:var(--muted)] mb-5">{creatorT(locale, 'creator.story.intelligenceBody')}</p>
        <Button href="/film/creating" className="btn-block">
          {creatorT(locale, 'creator.story.arrange')}
        </Button>
        <p className="text-[12px] text-[color:var(--muted)] mt-5 mb-0">{creatorT(locale, 'creator.lifeStory.later')}</p>
      </Card>
    </div>
  );
}
