'use client';

import Image from 'next/image';
import { memoryLibraryLocales } from '@/components/copy/memory-library-locales';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import {
  applyCreatorLibraryView,
  CREATOR_LIBRARY_FILTERS,
  CREATOR_LIBRARY_SORTS,
  creatorFilterLabel,
  type CreatorLibraryCard,
  type CreatorLibraryFilter,
  type CreatorLibrarySort,
} from '@/lib/library-filters';

const FILTER_SHORT: CreatorLibraryFilter[] = [
  'all',
  'processing',
  'ready',
  'needs_attention',
  'from_contributors',
];

const LIB_COPY = {
  en: {
    search: 'Search memories', sort: 'Sort', newest: 'Newest first', oldest: 'Oldest first', title: 'Title',
    preparing: 'Still preparing', filters: 'Memory filters', noneTitle: 'No memories match',
    noneBody: 'Try another filter, or clear the search. Uploads that are still preparing appear under “Still preparing”.',
    song: 'Personal song', contributor: 'Contributor', awaiting: 'Awaiting review',
    showing: (n: number, t: number) => `Showing ${n} of ${t}`,
    remove: 'Remove', confirm: 'Remove this memory? It also leaves the film.', yes: 'Yes, remove', cancel: 'Cancel',
    removeFailed: 'Could not remove this memory. Please try again.',
    filter: {
      all: 'All memories', processing: 'Still preparing', ready: 'Ready for film',
      needs_attention: 'Needs attention', from_contributors: 'From contributors',
    } as Record<string, string>,
    status: {
      ready: 'Ready for film', needs_attention: 'Needs attention', error: 'Needs attention',
      uploading: 'Uploading', processing: 'Preparing', queued: 'Waiting',
    } as Record<string, string>,
  },
  nl: {
    search: 'Herinneringen zoeken', sort: 'Sorteren', newest: 'Nieuwste eerst', oldest: 'Oudste eerst', title: 'Titel',
    preparing: 'Nog bezig', filters: 'Filters voor herinneringen', noneTitle: 'Geen herinneringen gevonden',
    noneBody: 'Kies een ander filter of maak de zoekopdracht leeg. Uploads die nog bezig zijn staan onder “Nog bezig”.',
    song: 'Persoonlijk lied', contributor: 'Bijdrage', awaiting: 'Wacht op beoordeling',
    showing: (n: number, t: number) => `${n} van ${t} getoond`,
    remove: 'Verwijderen', confirm: 'Deze herinnering verwijderen? Ze verdwijnt ook uit de film.', yes: 'Ja, verwijderen', cancel: 'Annuleren',
    removeFailed: 'Verwijderen is niet gelukt. Probeer het opnieuw.',
    filter: {
      all: 'Alle herinneringen', processing: 'Nog bezig', ready: 'Klaar voor de film',
      needs_attention: 'Vraagt aandacht', from_contributors: 'Van anderen',
    } as Record<string, string>,
    status: {
      ready: 'Klaar voor de film', needs_attention: 'Vraagt aandacht', error: 'Vraagt aandacht',
      uploading: 'Uploaden', processing: 'Wordt voorbereid', queued: 'Wacht',
    } as Record<string, string>,
  },
};

export function MemoryLibraryFilters({
  cards,
  locale = 'en',
}: {
  cards: CreatorLibraryCard[];
  locale?: string;
}) {
  const c =
    locale === 'nl' || locale === 'en'
      ? LIB_COPY[locale]
      : (memoryLibraryLocales[locale as keyof typeof memoryLibraryLocales] ?? LIB_COPY.en);
  const router = useRouter();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removing, startRemove] = useTransition();

  function removeMemory(id: string) {
    setRemoveError(null);
    startRemove(async () => {
      const response = await fetch(`/api/tributes/active/memories?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        setRemoveError(c.removeFailed);
        return;
      }
      setConfirmId(null);
      router.refresh();
    });
  }

  const [filter, setFilter] = useState<CreatorLibraryFilter>('all');
  const [sort, setSort] = useState<CreatorLibrarySort>('newest');
  const [query, setQuery] = useState('');

  const filtersInUse = useMemo(() => {
    return FILTER_SHORT.filter((item) => {
      if (item === 'all') return true;
      if (item === 'from_contributors') {
        return cards.some((c) => c.source === 'contributor') || filter === item;
      }
      if (item === 'processing') {
        return (
          cards.some(
            (c) => c.uiStatus === 'uploading' || c.uiStatus === 'processing' || c.uiStatus === 'queued',
          ) || filter === item
        );
      }
      if (item === 'needs_attention') {
        return cards.some((c) => c.uiStatus === 'needs_attention' || c.uiStatus === 'error') || filter === item;
      }
      return cards.some((c) => c.uiStatus === 'ready') || filter === item;
    });
  }, [cards, filter]);

  const visible = useMemo(
    () => applyCreatorLibraryView(cards, { filter, query, sort }),
    [cards, filter, query, sort],
  );

  const preparingCount = cards.filter(
    (c) => c.uiStatus === 'uploading' || c.uiStatus === 'processing' || c.uiStatus === 'queued',
  ).length;

  return (
    <>
      <div className="card !py-4 !px-5 mb-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex-1 min-w-[180px]">
          <span className="sr-only">{c.search}</span>
          <input
            className="field !min-h-[44px]"
            placeholder={`⌕  ${c.search}`}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
        <label className="text-[14px] text-[color:var(--muted)] flex items-center gap-2">
          <span className="sr-only">{c.sort}</span>
          <select
            className="field !min-h-[44px] !w-auto"
            value={sort}
            onChange={(event) => setSort(event.currentTarget.value as CreatorLibrarySort)}
          >
            {CREATOR_LIBRARY_SORTS.map((item) => (
              <option key={item} value={item}>
                {item === 'newest' ? c.newest : item === 'oldest' ? c.oldest : c.title}
              </option>
            ))}
          </select>
        </label>
        {preparingCount > 0 ? (
          <span className="text-[14px] text-[color:var(--accent)]">{c.preparing} ({preparingCount})</span>
        ) : null}
      </div>

      <div
        className="library-filter-bar mb-6"
        role="toolbar"
        aria-label={c.filters}
      >
        {filtersInUse.map((item) => (
          <button
            key={item}
            type="button"
            className={`library-filter-chip ${filter === item ? 'is-active' : ''}`}
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
          >
            {c.filter[item] ?? creatorFilterLabel(item)}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="card soft !p-7">
          <h3 className="serif text-[28px] m-0 mb-2">{c.noneTitle}</h3>
          <p className="text-[color:var(--muted)] m-0">{c.noneBody}</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((m) => (
            <article key={m.id} className="memory-card">
              <div className="relative h-[136px]">
                {m.uiStatus !== 'ready' && m.uiStatus !== 'needs_attention' ? (
                  <div className="flex h-full items-center justify-center rounded-[10px] bg-[color:var(--paper)] text-[14px] text-[color:var(--muted)]">
                    {c.status[m.uiStatus] ?? m.label}
                  </div>
                ) : m.contentType?.startsWith('audio/') ? (
                  <div className="flex h-full items-center justify-center rounded-[10px] bg-[color:var(--paper)] text-[14px] text-[color:var(--muted)]">
                    {c.song}
                  </div>
                ) : m.contentType?.startsWith('video/') ? (
                  <video src={m.imagePath} className="h-full w-full rounded-[10px] object-cover" muted />
                ) : (
                  <Image src={m.imagePath} alt="" fill className="object-cover rounded-[10px]" sizes="150px" />
                )}
              </div>
              <div className="py-2 pr-2 flex flex-col">
                <div className="text-[12px] font-medium text-[color:var(--accent)]">{m.year || '—'}</div>
                <h3 className="serif text-[17px] m-0 mt-2 leading-tight">{m.title}</h3>
                <p className="text-[12px] text-[color:var(--muted)] mt-auto mb-1">
                  {c.status[m.uiStatus] ?? m.label}
                  {m.source === 'contributor' ? ` · ${c.contributor}` : ''}
                  {m.reviewState === 'pending' ? ` · ${c.awaiting}` : ''}
                </p>
                {confirmId === m.id ? (
                  <div className="grid gap-2 mb-1" role="group" aria-label={c.confirm}>
                    <p className="text-[12px] m-0">{c.confirm}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn btn-primary !min-h-[36px] !px-3 !text-[13px]"
                        disabled={removing}
                        onClick={() => removeMemory(m.id)}
                      >
                        {c.yes}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost !min-h-[36px] !px-3 !text-[13px]"
                        disabled={removing}
                        onClick={() => setConfirmId(null)}
                      >
                        {c.cancel}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="self-start text-[12px] underline text-[color:var(--muted)] bg-transparent border-0 p-0 mb-1 cursor-pointer"
                    aria-label={`${c.remove}: ${m.title}`}
                    onClick={() => setConfirmId(m.id)}
                  >
                    {c.remove}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {removeError ? (
        <p className="text-[14px] text-[color:var(--accent)] mt-4" role="alert">
          {removeError}
        </p>
      ) : null}
      <p className="text-[14px] text-[color:var(--muted)] mt-4" role="status">
        {c.showing(visible.length, cards.length)}
        {filter !== 'all' ? ` · ${c.filter[filter] ?? creatorFilterLabel(filter)}` : ''}
        {CREATOR_LIBRARY_FILTERS.includes(filter) ? '' : ''}
      </p>
    </>
  );
}
