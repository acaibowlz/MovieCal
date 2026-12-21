import { and, desc, eq, exists, gt, notExists } from 'drizzle-orm';
import { db } from './db';
import { entries, titles, users, watchlist, type User } from './db/schema';
import { details } from './tmdb';
import { InputError, upsertTitle } from './entries';
import type { WatchItem } from '#lib/people.ts';

/** Diary entries made after the title was put on the watchlist: it has been watched (or started). */
const loggedSince = () =>
	db
		.select({ id: entries.id })
		.from(entries)
		.where(and(eq(entries.titleId, watchlist.titleId), gt(entries.createdAt, watchlist.addedAt)));

/**
 * The shared list, newest first. A title leaves it once it is logged; this is worked out here
 * instead of deleting the row, so removing a mistaken entry brings the title back.
 */
export async function allWatchlist(): Promise<WatchItem[]> {
	const rows = await db
		.select({ title: titles, addedBy: users.key, addedAt: watchlist.addedAt })
		.from(watchlist)
		.innerJoin(titles, eq(titles.id, watchlist.titleId))
		.innerJoin(users, eq(users.id, watchlist.addedBy))
		.where(notExists(loggedSince()))
		.orderBy(desc(watchlist.addedAt));
	return rows.map(({ title: t, addedBy, addedAt }) => ({
		titleId: t.id,
		tmdbId: t.tmdbId!, // only TMDB titles can be added
		kind: t.kind,
		title: t.title,
		yearLabel: t.yearLabel,
		posterPath: t.posterPath,
		credit: t.credit,
		runtime: t.runtime,
		seasons: t.seasonEpisodes?.length ?? null,
		addedBy,
		addedAt: addedAt.toISOString()
	}));
}

export async function addToWatchlist(kind: unknown, tmdbId: unknown, by: User) {
	if ((kind !== 'movie' && kind !== 'tv') || !Number.isInteger(tmdbId) || (tmdbId as number) < 1)
		throw new InputError('Unknown title');
	const info = await details(kind, tmdbId as number);
	await db.transaction(async (tx) => {
		const title = await upsertTitle(tx, info);
		const now = new Date();
		await tx
			.insert(watchlist)
			.values({ titleId: title.id, addedBy: by.id, addedAt: now })
			.onConflictDoUpdate({
				target: watchlist.titleId,
				set: { addedBy: by.id, addedAt: now },
				// watched before and wanted again: a new addition. Still on the list: keep who added it
				setWhere: exists(loggedSince())
			});
	});
}

export async function removeFromWatchlist(titleId: number) {
	await db.delete(watchlist).where(eq(watchlist.titleId, titleId));
}
