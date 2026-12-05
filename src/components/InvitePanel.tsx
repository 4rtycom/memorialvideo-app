'use client';

import { useRouter } from 'next/navigation';
import { inviteLocales } from '@/components/copy/invite-locales';
import { useState, useTransition } from 'react';
import type { LaunchLanguage } from '@memorialvideo/contracts';
import { Button } from '@/components/ui';
import { creatorT } from '@/lib/creator-ui-messages';

type InviteSummary = {
  id: string;
  scope: string;
  expiresAt: string;
  useCount: number;
  maxUses: number | null;
  revoked: boolean;
  usable: boolean;
  status?: 'active' | 'revoked' | 'expired' | 'max_uses';
};

type CollectionStatus = 'NOT_STARTED' | 'OPEN' | 'LOCKED';

const INVITE_COPY = {
  en: {
    revoked: 'Revoked', expired: 'Expired', maxUses: 'Max uses reached', active: 'Active',
    pepper: 'Invitations are not available right now. Please try again later.',
    createFailed: 'We could not create an invitation. Please try again.',
    copyFailed: 'Could not copy. Select the link and copy it yourself.',
    revokeFailed: 'Could not revoke that invitation.',
    limit: 'You have reached the maximum number of active invitations. Revoke one first.',
    title: 'Share a private invitation',
    body: 'Anyone you invite can open the link and add memories. No account needed.',
    placeholder: 'Create an invitation to get a private link',
    copy: 'Copy', copied: 'Copied', working: 'Working…', create: 'Create invitation', revoke: 'Revoke',
    progress: (m: number, c: number, u: number) => `Collected ${m} memories · ${c} from loved ones · ${u} invitation uses`,
    uses: 'uses', expires: 'expires',
    only: 'Only people with this invitation can contribute.',
    guestsSee: 'What guests will see', privateContribution: 'Private contribution',
    taps: 'Upload pictures and videos in a few taps.', noSignup: 'No sign-up · Your memories are private',
  },
  nl: {
    revoked: 'Ingetrokken', expired: 'Verlopen', maxUses: 'Maximaal gebruikt', active: 'Actief',
    pepper: 'Uitnodigingen zijn nu niet beschikbaar. Probeer het later opnieuw.',
    createFailed: 'De uitnodiging maken is niet gelukt. Probeer het opnieuw.',
    copyFailed: 'Kopiëren lukte niet. Selecteer de link en kopieer hem zelf.',
    revokeFailed: 'Deze uitnodiging intrekken is niet gelukt.',
    limit: 'Je hebt het maximale aantal actieve uitnodigingen bereikt. Trek er eerst een in.',
    title: 'Deel een privé-uitnodiging',
    body: 'Iedereen die je uitnodigt kan de link openen en herinneringen toevoegen. Geen account nodig.',
    placeholder: 'Maak een uitnodiging om een privélink te krijgen',
    copy: 'Kopiëren', copied: 'Gekopieerd', working: 'Bezig…', create: 'Uitnodiging maken', revoke: 'Intrekken',
    progress: (m: number, c: number, u: number) => `${m} herinneringen verzameld · ${c} van dierbaren · uitnodiging ${u} keer gebruikt`,
    uses: 'keer gebruikt', expires: 'verloopt',
    only: 'Alleen mensen met deze uitnodiging kunnen bijdragen.',
    guestsSee: 'Wat gasten zien', privateContribution: 'Privébijdrage',
    taps: 'Foto’s en video’s uploaden in een paar stappen.', noSignup: 'Geen account nodig · Je herinneringen blijven privé',
  },
};
type InviteCopy = (typeof INVITE_COPY)['en'];

function inviteStatusLabel(c: InviteCopy, invite: InviteSummary): string {
  if (invite.status === 'revoked' || invite.revoked) return c.revoked;
  if (invite.status === 'expired') return c.expired;
  if (invite.status === 'max_uses') return c.maxUses;
  if (!invite.usable) {
    if (Date.parse(invite.expiresAt) <= Date.now()) return c.expired;
    if (invite.maxUses != null && invite.useCount >= invite.maxUses) return c.maxUses;
    return c.expired;
  }
  return c.active;
}

type Progress = {
  photoCount: number;
  contributorPhotoCount: number;
  inviteUseCount: number;
};

export function InvitePanel({
  initialInvites,
  initialProgress,
  initialCollectionStatus,
  previewName,
  locale = 'en',
}: {
  initialInvites: InviteSummary[];
  initialProgress: Progress;
  initialCollectionStatus: CollectionStatus;
  previewName: string;
  locale?: LaunchLanguage;
}) {
  const c: InviteCopy =
    locale === 'nl' || locale === 'en'
      ? INVITE_COPY[locale]
      : (inviteLocales[locale as keyof typeof inviteLocales] ?? INVITE_COPY.en);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [invites, setInvites] = useState(initialInvites);
  const [progress, setProgress] = useState(initialProgress);
  const [collectionStatus, setCollectionStatus] = useState(initialCollectionStatus);
  const [actionUrl, setActionUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const collectionLocked = collectionStatus === 'LOCKED';

  function createInvite() {
    setError(null);
    setCopied(false);
    startTransition(async () => {
      const response = await fetch('/api/invites', { method: 'POST' });
      if (!response.ok) {
        setError(
          response.status === 503
            ? c.pepper
            : response.status === 409
              ? c.limit
              : c.createFailed,
        );
        return;
      }
      const body = (await response.json()) as {
        actionUrl: string;
        summary: InviteSummary;
      };
      setActionUrl(body.actionUrl);
      setInvites((prev) => [body.summary, ...prev]);
      const listed = await fetch('/api/invites');
      if (listed.ok) {
        const data = (await listed.json()) as {
          invites: InviteSummary[];
          progress: Progress;
          collectionStatus?: CollectionStatus;
        };
        setInvites(data.invites);
        setProgress(data.progress);
        if (data.collectionStatus) setCollectionStatus(data.collectionStatus);
      }
      router.refresh();
    });
  }

  function setCollection(action: 'open' | 'lock') {
    setError(null);
    startTransition(async () => {
      const response = await fetch('/api/collection', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!response.ok) {
        setError(creatorT(locale, 'creator.collection.error'));
        return;
      }
      const body = (await response.json()) as { collectionStatus: CollectionStatus };
      setCollectionStatus(body.collectionStatus);
      router.refresh();
    });
  }

  async function copyLink() {
    if (!actionUrl) return;
    try {
      await navigator.clipboard.writeText(actionUrl);
      setCopied(true);
    } catch {
      setError(c.copyFailed);
    }
  }

  function revoke(inviteId: string) {
    setError(null);
    startTransition(async () => {
      const response = await fetch('/api/invites/revoke', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ inviteId }),
      });
      if (!response.ok) {
        setError(c.revokeFailed);
        return;
      }
      setInvites((prev) =>
        prev.map((invite) =>
          invite.id === inviteId
            ? { ...invite, revoked: true, usable: false, status: 'revoked' }
            : invite,
        ),
      );
      router.refresh();
    });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <div className="card !p-8">
        <h2 className="serif text-[35px] m-0 mb-3">{c.title}</h2>
        <p className="text-[color:var(--muted)] mb-6">{c.body}</p>
        <div className="link-row mb-4">
          <div className="field flex items-center flex-1 !min-h-[61px] text-[14px] overflow-hidden">
            <span className="truncate">
              {actionUrl ?? c.placeholder}
            </span>
          </div>
          <Button onClick={copyLink} disabled={!actionUrl || pending}>
            {copied ? c.copied : c.copy}
          </Button>
        </div>
        <div className="flex flex-wrap gap-3 mb-4">
          <Button onClick={createInvite} disabled={pending}>
            {pending ? c.working : c.create}
          </Button>
          {collectionLocked ? (
            <Button
              variant="secondary"
              onClick={() => setCollection('open')}
              disabled={pending}
              data-testid="collection-open"
            >
              {creatorT(locale, 'creator.collection.open')}
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={() => setCollection('lock')}
              disabled={pending || collectionStatus === 'NOT_STARTED'}
              data-testid="collection-lock"
            >
              {creatorT(locale, 'creator.collection.lock')}
            </Button>
          )}
        </div>
        <p
          className="text-[14px] text-[color:var(--muted)] mb-4"
          data-testid="collection-status"
          role="status"
        >
          {collectionLocked
            ? creatorT(locale, 'creator.collection.statusLocked')
            : collectionStatus === 'OPEN'
              ? creatorT(locale, 'creator.collection.statusOpen')
              : creatorT(locale, 'creator.collection.statusNotStarted')}
        </p>
        {error ? (
          <p className="text-[14px] text-[color:var(--accent)] mb-4" role="alert">
            {error}
          </p>
        ) : null}
        <p className="text-[14px] text-[color:var(--muted)] mb-4">
          {c.progress(progress.photoCount, progress.contributorPhotoCount, progress.inviteUseCount)}
        </p>
        {invites.length > 0 ? (
          <ul className="list-none p-0 m-0 grid gap-3">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="border-t border-[color:var(--border)] pt-3 flex flex-wrap items-center justify-between gap-3 text-[14px]"
              >
                <span className="text-[color:var(--muted)]">
                  {inviteStatusLabel(c, invite)} · {invite.useCount}
                  {invite.maxUses != null ? `/${invite.maxUses}` : ''} {c.uses} · {c.expires}{' '}
                  <span suppressHydrationWarning>
                    {new Date(invite.expiresAt).toLocaleDateString(locale, { dateStyle: 'medium' })}
                  </span>
                </span>
                {invite.usable ? (
                  <Button variant="secondary" onClick={() => revoke(invite.id)} disabled={pending}>
                    {c.revoke}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="border-t border-[color:var(--border)] pt-5 mt-6 text-[14px] text-[color:var(--muted)]">
          ♧  {c.only}
        </div>
      </div>
      <div className="card soft !p-6">
        <h3 className="serif text-[30px] m-0 mb-4">{c.guestsSee}</h3>
        <div className="bg-[color:var(--primary)] text-white rounded-[9px] px-4 py-4">
          <div className="serif text-[26px]">{previewName}</div>
          <p className="text-[14px] text-[color:var(--cinema-soft)] m-0 mt-1">{c.privateContribution}</p>
        </div>
        <p className="text-[color:var(--muted)] mt-5 mb-2">{c.taps}</p>
        <p className="text-[12px] text-[color:var(--muted)] m-0">{c.noSignup}</p>
      </div>
    </div>
  );
}
