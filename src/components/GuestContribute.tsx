'use client';

import Image from 'next/image';
import { viewerLanguage } from '@/lib/client-locale';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { LaunchLanguage } from '@memorialvideo/contracts';
import { Button, ErrorState } from '@/components/ui';
import { creatorT } from '@/lib/creator-ui-messages';
import { classifyInviteRedeemFailure, inviteRedeemMessage } from '@/lib/async-ui';
import { prepareUploadFile, isHeicFile } from '@/lib/prepare-upload-file';
import {
  uploadAuthorizedFile,
  type AuthorizeResponse,
} from '@/lib/local-tus-upload';

/** The guest has no account yet: use the language cookie or the browser language. */
const navigatorLocale = viewerLanguage;

type GuestInfo = {
  displayName: string;
  years: string;
};

export function GuestContribute() {
  const [guest, setGuest] = useState<GuestInfo | null>(null);
  const [phase, setPhase] = useState<'redeeming' | 'ready' | 'uploading' | 'thanks' | 'error'>(
    'redeeming',
  );
  const [error, setError] = useState<string | null>(null);
  const [retryable, setRetryable] = useState(false);
  const [rights, setRights] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [locale, setLocale] = useState<LaunchLanguage>('en');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef('');
  const started = useRef(false);

  useEffect(() => {
    void fetch('/api/locale')
      .then((response) => response.json())
      .then((body: { locale?: LaunchLanguage }) => {
        if (body.locale) setLocale(body.locale);
      })
      .catch(() => undefined);
  }, []);

  function redeem() {
    const token = tokenRef.current;
    if (!token) {
      setPhase('error');
      setError(inviteRedeemMessage('incomplete', navigatorLocale()));
      setRetryable(false);
      return;
    }
    setPhase('redeeming');
    setError(null);
    setRetryable(false);
    startTransition(async () => {
      try {
        const response = await fetch('/api/invites/redeem', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          const code = body.error;
          setPhase('error');
          setError(inviteRedeemMessage(code, navigatorLocale()));
          setRetryable(classifyInviteRedeemFailure(code) === 'retryable');
          return;
        }
        const body = (await response.json()) as GuestInfo;
        setGuest(body);
        setPhase('ready');
        // Clear token from address bar without reload.
        window.history.replaceState(null, '', '/guest');
        tokenRef.current = '';
      } catch {
        setPhase('error');
        setError(inviteRedeemMessage(undefined, navigatorLocale()));
        setRetryable(true);
      }
    });
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    const token = params.get('t') ?? '';
    if (!token || token.length < 16) {
      // No token in the address bar: continue an existing guest session if there is one.
      void fetch('/api/invites/redeem', { cache: 'no-store' })
        .then(async (response) => {
          if (!response.ok) {
            const body = (await response.json().catch(() => ({}))) as { error?: string };
            setPhase('error');
            setError(inviteRedeemMessage(body.error === 'no_session' ? 'incomplete' : body.error, navigatorLocale()));
            setRetryable(false);
            return;
          }
          setGuest((await response.json()) as GuestInfo);
          setPhase('ready');
        })
        .catch(() => {
          setPhase('error');
          setError(inviteRedeemMessage(undefined, navigatorLocale()));
          setRetryable(true);
        });
      return;
    }
    tokenRef.current = token;
    redeem();
  }, []);

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const audio = file.type.startsWith('audio/') || /\.(mp3|wav|m4a)$/i.test(file.name);
    if (audio && !rights) {
      setError('Confirm you have the rights to this personal song before uploading it.');
      return;
    }
    setError(null);
    setProgress(null);
    setPhase('uploading');
    startTransition(async () => {
      try {
        if (isHeicFile(file)) {
          setProgress(creatorT(locale, 'creator.memories.preparingHeic'));
        }
        const prepared = await prepareUploadFile(file);
        const uploadFile = prepared.file;
        const response = await fetch('/api/uploads/contributor/authorize', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            title: file.name.replace(/\.[^.]+$/, '').slice(0, 160) || 'Shared memory',
            filename: uploadFile.name,
            contentType: uploadFile.type || 'application/octet-stream',
            byteSize: uploadFile.size,
            year: '',
            contributorName: name.trim() || undefined,
            contributorNote: note.trim() || undefined,
            musicRightsConfirmed: audio ? true : undefined,
          }),
        });
        if (!response.ok) {
          const detail = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(detail.error === 'memory_limit' ? 'memory_limit' : `authorize_${response.status}`);
        }
        const auth = (await response.json()) as AuthorizeResponse;
        if (!auth.assetId) {
          throw new Error('missing_upload');
        }
        await uploadAuthorizedFile({
          auth,
          file: uploadFile,
          onProgress: (sent, total) => {
            setProgress(`${Math.round((sent / total) * 100)}%`);
          },
        });
        setPhase('thanks');
      } catch (caught) {
        setPhase('ready');
        const full = caught instanceof Error && caught.message === 'memory_limit';
        const unsupported =
          caught instanceof Error && (caught.message === 'authorize_415' || caught.message === 'complete_415');
        setError(
          full
            ? creatorT(locale, 'creator.guest.full')
            : unsupported
            ? creatorT(locale, 'creator.memories.unsupported')
            : isHeicFile(file)
            ? creatorT(locale, 'creator.memories.heic')
            : creatorT(locale, 'creator.guest.uploadFailed'),
        );
      }
    });
  }

  if (phase === 'redeeming') {
    return (
      <main id="main" className="guest-main px-6 pt-16 text-center" tabIndex={-1}>
        <p className="eyebrow">{creatorT(locale, 'creator.guest.openingEyebrow')}</p>
        <h1 className="serif text-[40px] leading-[1.05] m-0">{creatorT(locale, 'creator.guest.oneMoment')}</h1>
      </main>
    );
  }

  if (phase === 'error') {
    return (
      <main id="main" className="guest-main px-6 pt-16 text-center" tabIndex={-1}>
        <p className="eyebrow">{creatorT(locale, 'creator.guest.invitationEyebrow')}</p>
        <h1 className="serif text-[40px] leading-[1.05] m-0 mb-4">{creatorT(locale, 'creator.guest.unable')}</h1>
        <div className="max-w-md mx-auto mb-8 text-left">
          <ErrorState
            title={error ?? inviteRedeemMessage(undefined, navigatorLocale())}
            body={creatorT(locale, 'creator.guest.notStarted')}
            action={
              retryable ? (
                <Button onClick={redeem}>{creatorT(locale, 'creator.guest.tryAgain')}</Button>
              ) : (
                <Button href="/" variant="secondary">
                  {creatorT(locale, 'creator.guest.back')}
                </Button>
              )
            }
          />
        </div>
        {retryable ? (
          <Link href="/" className="btn btn-secondary btn-block">
            {creatorT(locale, 'creator.guest.back')}
          </Link>
        ) : null}
      </main>
    );
  }

  if (phase === 'thanks') {
    return (
      <main id="main" className="guest-main px-6 pt-16 text-center" tabIndex={-1}>
        <p className="eyebrow">{creatorT(locale, 'creator.guest.thanksEyebrow')}</p>
        <h1 className="serif text-[46px] leading-[1.05] m-0 mb-5">{creatorT(locale, 'creator.guest.received')}</h1>
        <p className="text-[color:var(--muted)] mb-10">{creatorT(locale, 'creator.guest.review')}</p>
        <div className="card soft !p-6 mb-8 text-left">
          <div className="serif text-[28px] mb-2">{creatorT(locale, 'creator.guest.held')}</div>
          <p className="text-[color:var(--muted)] m-0">{creatorT(locale, 'creator.guest.privateNote')}</p>
        </div>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => setPhase('ready')}>
          {creatorT(locale, 'creator.guest.addAnother')}
        </button>
      </main>
    );
  }

  return (
    <main id="main" className="guest-main px-6 pt-8" tabIndex={-1}>
      <div className="relative h-[220px] rounded-[10px] overflow-hidden mb-6">
        <Image src="/fixtures/guest-portrait.png" alt="" fill className="object-cover" sizes="342px" priority />
        <div className="absolute inset-x-0 bottom-0 bg-[color:var(--primary)] text-white px-5 py-4">
          <div className="serif text-[34px] leading-none">
            {guest?.displayName ?? creatorT(locale, 'creator.guest.lovedOne')}
          </div>
          {guest?.years ? (
            <div className="text-[14px] text-[color:var(--cinema-soft)] mt-1">{guest.years}</div>
          ) : null}
        </div>
      </div>
      <p className="eyebrow">{creatorT(locale, 'creator.guest.lovingEyebrow')}</p>
      <h1 className="serif text-[42px] leading-[1.03] m-0 mb-4">
        {creatorT(locale, 'creator.guest.shareMemory')}
        {guest?.displayName ? (
          <>
            <br />
            {creatorT(locale, 'creator.guest.ofName').replace('{name}', guest.displayName.split(' ')[0] ?? '')}
          </>
        ) : (
          '.'
        )}
      </h1>
      <p className="text-[15px] text-[color:var(--muted)] mb-6">
        {creatorT(locale, 'creator.guest.noAccount')}
      </p>

      <label className="block font-medium mb-2" htmlFor="guest-name">
        {creatorT(locale, 'creator.guest.firstName')}
      </label>
      <input
        id="guest-name"
        className="field mb-4"
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
        maxLength={40}
        autoComplete="given-name"
      />
      <label className="block font-medium mb-2" htmlFor="guest-note">
        {creatorT(locale, 'creator.guest.note')}
      </label>
      <textarea
        id="guest-note"
        className="field textarea mb-6"
        value={note}
        onChange={(event) => setNote(event.currentTarget.value)}
        maxLength={280}
      />

      <div className="card mb-4 !p-6">
        <div className="text-[35px] text-[color:var(--accent)] mb-2">＋</div>
        <div className="font-medium text-[20px] mb-1">{creatorT(locale, 'creator.guest.choose')}</div>
        <p className="text-[14px] text-[color:var(--muted)] m-0">
          JPG, PNG, HEIC, MP4, MP3, WAV
        </p>
        <label className="flex items-start gap-2 text-[12px] text-[color:var(--muted)] text-left mt-3">
          <input type="checkbox" checked={rights} onChange={(event) => setRights(event.target.checked)} />
          <span>{creatorT(locale, 'creator.guest.songRights')}</span>
        </label>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,video/mp4,video/quicktime,audio/mpeg,audio/wav,audio/mp4,.mp3,.wav,.m4a,.mov"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onFileChange}
        />
        <button
          type="button"
          className="btn btn-primary btn-block mt-5"
          disabled={pending || phase === 'uploading'}
          onClick={() => inputRef.current?.click()}
        >
          {phase === 'uploading'
            ? `${creatorT(locale, 'creator.memories.uploading')}${progress ? ` ${progress}` : ''}`
            : `${creatorT(locale, 'creator.guest.addMedia')}`}
        </button>
      </div>
      {error ? (
        <p className="text-[14px] text-[color:var(--accent)]" role="alert">
          {error}
        </p>
      ) : null}
      <p className="text-center text-[12px] text-[color:var(--muted)] mt-4">
        No account needed · Private invitation
      </p>
    </main>
  );
}
