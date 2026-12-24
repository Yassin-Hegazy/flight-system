'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { FormAlert } from '@/components/auth-card';
import { BlankPage } from '@/components/page-parts';
import { BUTTON_QUIET, CARD, HEADING, SIZE_MD, TEXT_LINK } from '@/components/ui';
import {
  type EmailPreference,
  getPreferences,
  listNotifications,
  markAllRead,
  markRead,
  type Notification,
  setPreference,
  typeLabel,
} from '@/lib/account-api';
import { errorMessage } from '@/lib/api';
import { formatInstant } from '@/lib/format';
import { cn } from '@/lib/utils';

const QUIET = `${BUTTON_QUIET} ${SIZE_MD}`;

/** The inbox: what happened, which of it is unread, mark one or all read (US-NT-03..05). */
export function InboxView() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const inbox = useQuery({
    queryKey: ['notifications', page],
    queryFn: () => listNotifications(page),
    retry: false,
  });
  // The header's badge reads the same list, so one refresh updates both.
  const refresh = () => client.invalidateQueries({ queryKey: ['notifications'] });
  const one = useMutation({ mutationFn: markRead, onSuccess: refresh });
  const all = useMutation({ mutationFn: markAllRead, onSuccess: refresh });

  if (inbox.isPending) return <p role="status">Loading your notifications…</p>;
  if (inbox.isError) return <FormAlert message={errorMessage(inbox.error)} />;
  const { items, unread, total, pageSize } = inbox.data;
  const failure = one.error ?? all.error;

  return (
    <section aria-label="Inbox" className={`${CARD} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p data-testid="unread-count" role="status" className={HEADING}>
          {unread} unread
        </p>
        <button
          type="button"
          onClick={() => all.mutate()}
          disabled={unread === 0 || all.isPending}
          className={QUIET}
        >
          Mark all as read
        </button>
      </div>
      <FormAlert message={failure ? errorMessage(failure) : null} />
      {items.length === 0 ? (
        <BlankPage title="Nothing here yet." />
      ) : (
        <ul aria-label="Notifications" className="flex flex-col gap-4">
          {items.map((item) => (
            <Item
              key={item.id}
              item={item}
              onRead={() => one.mutate(item.id)}
              busy={one.isPending && one.variables === item.id}
            />
          ))}
        </ul>
      )}
      {total > pageSize && (
        <nav aria-label="Notification pages" className="flex items-center justify-between gap-2">
          <button
            type="button"
            className={QUIET}
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span className="text-base text-ink-soft">Page {page}</span>
          <button
            type="button"
            className={QUIET}
            disabled={page * pageSize >= total}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}

interface ItemProps {
  item: Notification;
  onRead: () => void;
  busy: boolean;
}

/** Unread is said in words and marked with a red dot on a wash of colour; both are only extra. */
function Item({ item, onRead, busy }: ItemProps) {
  const title = <span className="text-xl leading-tight font-bold">{item.title}</span>;
  return (
    <li
      className={cn(
        'grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-center',
        item.read ? 'not-first:line-top' : 'wash-cream',
      )}
    >
      <div className="flex flex-col gap-1">
        <p className="flex flex-wrap items-center gap-x-2 text-base text-ink-soft">
          {!item.read && (
            <span
              aria-hidden="true"
              className="size-4 bg-[url(/sketch/spot.webp)] bg-contain bg-center bg-no-repeat"
            />
          )}
          {item.read ? 'Read' : 'Unread'} · {typeLabel(item.type)} ·{' '}
          <time dateTime={item.createdAt}>{formatInstant(item.createdAt)}</time>
        </p>
        {item.link?.startsWith('/') ? (
          <Link href={item.link} className={`${TEXT_LINK} self-start`}>
            {title}
          </Link>
        ) : (
          title
        )}
        <p className="text-lg leading-snug">{item.body}</p>
      </div>
      {!item.read && (
        <button
          type="button"
          onClick={onRead}
          disabled={busy}
          aria-label={`Mark as read: ${item.title}`}
          className={QUIET}
        >
          Mark as read
        </button>
      )}
    </li>
  );
}

/** Which notification types are also sent by email (US-NT-07). Each change is saved by itself. */
export function EmailPreferences() {
  const client = useQueryClient();
  const key = ['notification-preferences'];
  const preferences = useQuery({ queryKey: key, queryFn: getPreferences, retry: false });
  // What the traveler just ticked, shown at once; dropped once the server has answered, so the
  // saved API value stays the source of truth instead of a stale local choice masking it.
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const save = useMutation({
    mutationFn: ({ type, email }: EmailPreference) => setPreference(type, email),
    onSettled: async (_data, _error, { type }) => {
      await client.invalidateQueries({ queryKey: key });
      setChosen((current) =>
        Object.fromEntries(Object.entries(current).filter(([name]) => name !== type)),
      );
    },
  });

  if (!preferences.data) return null;
  return (
    <fieldset className={`${CARD} flex flex-col gap-4`}>
      <legend className={`${HEADING} float-left w-full`}>Also send by email</legend>
      <p className="text-lg text-ink-soft">
        Every notification appears in this inbox. Tick a type to get it by email too.
      </p>
      <FormAlert message={save.isError ? errorMessage(save.error) : null} />
      <ul className="grid gap-4 sm:grid-cols-2">
        {preferences.data.preferences.map(({ type, email }) => (
          <li key={type}>
            <label className="flex cursor-pointer items-center gap-3 text-lg">
              <input
                type="checkbox"
                checked={chosen[type] ?? email}
                onChange={(event) => {
                  const next = event.target.checked;
                  setChosen((current) => ({ ...current, [type]: next }));
                  save.mutate({ type, email: next });
                }}
              />
              {typeLabel(type)}
            </label>
          </li>
        ))}
      </ul>
      {save.isSuccess && (
        <p role="status" className="text-lg font-bold">
          Email preference saved.
        </p>
      )}
    </fieldset>
  );
}
