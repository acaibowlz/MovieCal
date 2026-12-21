import { and, eq, exists, inArray } from 'drizzle-orm';
import { GUEST_USERS, OWNER_USERS } from '$app/env/private';
import { checkDistinct, type AllowedUser } from '#lib/allowedUsers.ts';
import type { Person } from '#lib/people.ts';
import { db } from './db';
import { entries, entryViewers, users } from './db/schema';

/*
 * Who may see what. The two owners share everything they log; a guest has a diary of their own.
 * Neither side sees the other's, and guests don't see each other's. Every query for entries,
 * rankings or the watchlist goes through this file.
 */

const EVERYONE = [...OWNER_USERS, ...GUEST_USERS];
checkDistinct(EVERYONE);

type Viewer = { key: string };

export const allowedByEmail = (email: string) =>
	EVERYONE.find((u) => u.email === email.toLowerCase());

/** Still in OWNER_USERS / GUEST_USERS, with this email? */
export const isAllowed = (user: Viewer & { email: string }) =>
	EVERYONE.some((u) => u.key === user.key && u.email === user.email);

/** The people whose data this person may see and change: both owners, or only the guest. */
export function circleOf(user: Viewer): AllowedUser[] {
	if (OWNER_USERS.some((u) => u.key === user.key)) return OWNER_USERS;
	return GUEST_USERS.filter((u) => u.key === user.key);
}

export const circleKeys = (user: Viewer) => circleOf(user).map((u) => u.key);

/** For the pages, in the order that sets their colors. */
export const people = (user: Viewer): Person[] =>
	circleOf(user).map(({ key, name }) => ({ key, name }));

/** Choices for the person filter; "together" only makes sense for two. */
export function whoOptions(user: Viewer): string[] {
	const keys = circleKeys(user);
	return keys.length > 1 ? [...keys, 'together'] : keys;
}

/** SQL condition on `entries`: watched by someone in this person's circle. */
export const visibleTo = (user: Viewer) =>
	exists(
		db
			.select({ id: entryViewers.entryId })
			.from(entryViewers)
			.innerJoin(users, eq(users.id, entryViewers.userId))
			.where(and(eq(entryViewers.entryId, entries.id), inArray(users.key, circleKeys(user))))
	);

/** Which watchlist this person uses: the owners share one, each guest has their own. */
export const watchlistOf = (user: Viewer) =>
	OWNER_USERS.some((u) => u.key === user.key) ? 'owners' : `guest:${user.key}`;
