import { and, desc, eq, exists, gt, isNull, notExists, or } from 'drizzle-orm';
import { visibleTo, watchlistOf } from './access';
import { db } from './db';
import { entries, titles, users, watchlist, type User } from './db/schema';
import { fullDetails } from './tmdb';
import { InputError, upsertTitle } from './entries';
import type { WatchItem } from '#lib/people.ts';

/**
 * Diary entries made after the title was put on the watchlist: it has been watched (or started).
 * If a season was chosen, only that season counts. Only entries of the list's own people.
 */
const loggedSince = (user: User) =>
	db
		.select({ id: entries.id })
		.from(entries)
		.where(
			and(
				eq(entries.titleId, watchlist.titleId),
				visibleTo(user),
				gt(entries.createdAt, watchlist.addedAt),
				or(isNull(watchlist.season), eq(entries.season, watchlist.season))
			)
		);

/**
 * This person's list, newest first. A title leaves it once it is logged; this is worked out here
 * instead of deleting the row, so removing a mistaken entry brings the title back.
 */
export async function allWatchlist(user: User): Promise<WatchItem[]> {
	const rows = await db
		.select({
			title: titles,
			season: watchlist.season,
			addedBy: users.key,
			addedAt: watchlist.addedAt
		})
		.from(watchlist)
		.innerJoin(titles, eq(titles.id, watchlist.titleId))
		.innerJoin(users, eq(users.id, watchlist.addedBy))
		.where(and(eq(watchlist.list, watchlistOf(user)), notExists(loggedSince(user))))
		.orderBy(desc(watchlist.addedAt));
	return rows.map(({ title: t, season, addedBy, addedAt }) => ({
		titleId: t.id,
		tmdbId: t.tmdbId!, // only TMDB titles can be added
		kind: t.kind,
		title: t.title,
		yearLabel: t.yearLabel,
		posterPath: t.posterPath,
		credit: t.credit,
		runtime: (season && t.seasonRuntimes?.[season - 1]) || t.runtime,
		seasons: t.seasonEpisodes?.length ?? null,
		season,
		episodes:
			(season
				? t.seasonEpisodes?.[season - 1]
				: t.seasonEpisodes?.reduce((sum, n) => sum + n, 0)) || null,
		addedBy,
		addedAt: addedAt.toISOString()
	}));
}

export async function addToWatchlist(kind: unknown, tmdbId: unknown, by: User) {
	if ((kind !== 'movie' && kind !== 'tv') || !Number.isInteger(tmdbId) || (tmdbId as number) < 1)
		throw new InputError('Unknown title');
	const info = await fullDetails(kind, tmdbId as number);
	await db.transaction(async (tx) => {
		const title = await upsertTitle(tx, info);
		const now = new Date();
		await tx
			.insert(watchlist)
			.values({ list: watchlistOf(by), titleId: title.id, addedBy: by.id, addedAt: now })
			.onConflictDoUpdate({
				target: [watchlist.list, watchlist.titleId],
				set: { season: null, addedBy: by.id, addedAt: now },
				// watched before and wanted again: a new addition. Still on the list: keep who added it
				setWhere: exists(loggedSince(by))
			});
	});
}

/** Chooses which season of a listed series to watch; null = any. */
export async function setWatchlistSeason(titleId: number, season: unknown, by: User) {
	const title = await db.query.titles.findFirst({ where: eq(titles.id, titleId) });
	if (title?.kind !== 'tv') throw new InputError('Series not found');
	const seasons = title.seasonEpisodes?.length ?? 0;
	if (
		season !== null &&
		!(Number.isInteger(season) && (season as number) >= 1 && (season as number) <= seasons)
	)
		throw new InputError('Invalid season');
	await db
		.update(watchlist)
		.set({ season: season as number | null })
		.where(and(eq(watchlist.list, watchlistOf(by)), eq(watchlist.titleId, titleId)));
}

export async function removeFromWatchlist(titleId: number, by: User) {
	await db
		.delete(watchlist)
		.where(and(eq(watchlist.list, watchlistOf(by)), eq(watchlist.titleId, titleId)));
}
