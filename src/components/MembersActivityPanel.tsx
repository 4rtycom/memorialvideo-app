'use client';

import { useState, useTransition } from 'react';
import { membersLocales } from '@/components/copy/people-members-locales';
import { Button, Card } from '@/components/ui';

type Member = {
  id: string;
  label: string;
  role: string;
  status: string;
  createdAt: string;
};

type Activity = {
  id: string;
  code: string;
  correlationId?: string;
  createdAt: string;
};

type PanelCopy = {
  title: string;
  body: string;
  placeholder: string;
  add: string;
  revoke: string;
  revokeError: string;
  addError: string;
  activity: string;
  activityBody: string;
  none: string;
  roles: Record<string, string>;
  revoked: string;
  events: Record<string, string>;
};

const COPY: Record<'en' | 'nl', PanelCopy> = {
  en: {
    title: 'Family members',
    body: 'Keep a list of who is helping. To let someone add photos, send them an invitation link from Contributors.',
    placeholder: 'Name',
    add: 'Add',
    revoke: 'Remove',
    revokeError: 'Could not remove that person.',
    addError: 'Could not add that person.',
    activity: 'Activity',
    activityBody: 'What happened in this tribute. Names of files and messages are not shown here.',
    none: 'No activity yet.',
    roles: { owner: 'Owner', editor: 'Can edit', viewer: 'Can view' },
    revoked: 'removed',
    events: {
      tribute_created: 'Tribute created',
      memory_added: 'Memory added',
      invite_created: 'Invitation created',
      invite_revoked: 'Invitation revoked',
      timeline_edited: 'Film edited',
      render_enqueued: 'Film being made',
      render_failed: 'Film could not be finished',
      render_ready: 'Film ready',
      share_created: 'Private link created',
      member_added: 'Family member added',
      checklist_updated: 'Ceremony checklist updated',
      pack_fulfilled: 'Memorial Pack unlocked',
      placement_proposed: 'Placement suggested for a contribution',
      placement_confirmed: 'Placement confirmed or undone',
      collaboration_decision: 'Family decision recorded',
    },
  },
  nl: {
    title: 'Familieleden',
    body: 'Houd bij wie er meehelpt. Wil je dat iemand foto’s toevoegt, stuur dan een uitnodigingslink via Bijdragen.',
    placeholder: 'Naam',
    add: 'Toevoegen',
    revoke: 'Verwijderen',
    revokeError: 'Deze persoon verwijderen is niet gelukt.',
    addError: 'Deze persoon toevoegen is niet gelukt.',
    activity: 'Activiteit',
    activityBody: 'Wat er in deze herdenking is gebeurd. Bestandsnamen en berichten staan hier niet.',
    none: 'Nog geen activiteit.',
    roles: { owner: 'Eigenaar', editor: 'Mag bewerken', viewer: 'Mag bekijken' },
    revoked: 'verwijderd',
    events: {
      tribute_created: 'Herdenking aangemaakt',
      memory_added: 'Herinnering toegevoegd',
      invite_created: 'Uitnodiging gemaakt',
      invite_revoked: 'Uitnodiging ingetrokken',
      timeline_edited: 'Film aangepast',
      render_enqueued: 'Film wordt gemaakt',
      render_failed: 'Film kon niet worden afgemaakt',
      render_ready: 'Film klaar',
      share_created: 'Privélink gemaakt',
      member_added: 'Familielid toegevoegd',
      checklist_updated: 'Checklist voor de dienst bijgewerkt',
      pack_fulfilled: 'Herdenkingspakket ontgrendeld',
      placement_proposed: 'Plaats voorgesteld voor een bijdrage',
      placement_confirmed: 'Plaats bevestigd of teruggedraaid',
      collaboration_decision: 'Familiebesluit vastgelegd',
    },
  },
};


export function MembersActivityPanel({
  initialMembers,
  initialActivity,
  locale = 'en',
}: {
  initialMembers: Member[];
  initialActivity: Activity[];
  locale?: string;
}) {
  const copy: PanelCopy =
    locale === 'nl' || locale === 'en'
      ? COPY[locale]
      : (membersLocales[locale as keyof typeof membersLocales] ?? COPY.en);
  const [members, setMembers] = useState(initialMembers);
  const [activity, setActivity] = useState(initialActivity);
  const [label, setLabel] = useState('');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function refresh() {
    return fetch('/api/members')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { members: Member[]; activity: Activity[] } | null) => {
        if (!data) return;
        setMembers(data.members);
        setActivity(data.activity);
      });
  }

  function inviteMember() {
    if (!label.trim()) return;
    setError(null);
    startTransition(async () => {
      const response = await fetch('/api/members', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ label: label.trim(), role: 'viewer' }),
      });
      if (!response.ok) {
        setError(copy.addError);
        return;
      }
      setLabel('');
      await refresh();
    });
  }

  function revoke(memberId: string) {
    startTransition(async () => {
      const response = await fetch('/api/members', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ memberId, action: 'revoke' }),
      });
      if (!response.ok) {
        setError(copy.revokeError);
        return;
      }
      await refresh();
    });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2 mt-8">
      <Card className="!p-6">
        <h3 className="serif text-[28px] m-0 mb-3">{copy.title}</h3>
        <p className="text-[color:var(--muted)] mb-4">{copy.body}</p>
        <div className="flex gap-2 mb-4">
          <input
            className="field flex-1 !min-h-[48px]"
            placeholder={copy.placeholder} aria-label={copy.placeholder}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={80}
          />
          <Button disabled={pending || !label.trim()} onClick={inviteMember}>
            {copy.add}
          </Button>
        </div>
        {error ? (
          <p className="text-[14px] text-[color:var(--accent)] mb-3" role="alert">
            {error}
          </p>
        ) : null}
        <ul className="list-none p-0 m-0 grid gap-2 text-[14px]">
          {members.map((member) => (
            <li key={member.id} className="flex justify-between gap-3 items-center">
              <span>
                {member.role === 'owner' && (member.label === 'Owner' || member.label === copy.roles.owner)
                  ? copy.roles.owner
                  : `${member.label} · ${copy.roles[member.role] ?? member.role}`}
                {member.status === 'revoked' ? ` · ${copy.revoked}` : ''}
              </span>
              {member.role !== 'owner' && member.status !== 'revoked' ? (
                <Button variant="ghost" disabled={pending} onClick={() => revoke(member.id)}>
                  {copy.revoke}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>
      <Card soft className="!p-6">
        <h3 className="serif text-[28px] m-0 mb-3">{copy.activity}</h3>
        <p className="text-[color:var(--muted)] mb-4">{copy.activityBody}</p>
        <ul className="list-none p-0 m-0 grid gap-2 text-[14px] text-[color:var(--muted)]">
          {activity.length === 0 ? (
            <li>{copy.none}</li>
          ) : (
            activity.map((event) => (
              <li key={event.id}>
                {copy.events[event.code] ?? event.code}
                <span suppressHydrationWarning>
                  {' · '}
                  {new Date(event.createdAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
              </li>
            ))
          )}
        </ul>
      </Card>
    </div>
  );
}
