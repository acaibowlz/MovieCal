import { and, desc, exists, eq, ilike, inArray, or } from 'drizzle-orm';
import { circleKeys, visibleTo } from './access';
import { db } from './db';
import { entries, titles, type User } from './db/schema';
import { whoOf } from './entries';
import { search } from './tmdb';
import type { WatchedTitle } from '#lib/people.ts';

/**
 * Logged titles matching the query, by anyone `viewer` may see, last watched first. Matches the saved title,
 * and also what TMDB finds, so a film saved in English turns up under its Chinese name too.
 */
export async function searchWatched(query: string, viewer: User): Promise<WatchedTitle[]> {
	const found = await search(query, 0, 20).catch((e: unknown) => {
		console.error(e);
		return null; // TMDB is down: the saved titles can still answer
	});
	const ids = (kind: 'movie' | 'tv') =>
		(found?.results ?? []).filter((r) => r.kind === kind).map((r) => r.tmdbId);
	const rows = await db.query.titles.findMany({
		where: and(
			or(
				ilike(titles.title, `%${query.replace(/[\\%_]/g, '\\$&')}%`),
				and(eq(titles.kind, 'movie'), inArray(titles.tmdbId, ids('movie'))),
				and(eq(titles.kind, 'tv'), inArray(titles.tmdbId, ids('tv')))
			),
			exists(
				db
					.select({ id: entries.id })
					.from(entries)
					.where(and(eq(entries.titleId, titles.id), visibleTo(viewer)))
			)
		),
		with: {
			entries: {
				with: { viewers: { with: { user: true } } },
				orderBy: [desc(entries.startedOn), desc(entries.id)]
			}
		},
		limit: 30
	});
	// without TMDB, finding nothing doesn't mean it wasn't watched
	if (!found && !rows.length) throw new Error('Search is unavailable');
	const keys = circleKeys(viewer);
	return rows
		.map((t) => ({
			titleId: t.id,
			kind: t.kind,
			title: t.title,
			yearLabel: t.yearLabel,
			posterPath: t.posterPath,
			entries: t.entries
				.filter((e) => e.viewers.some((v) => keys.includes(v.user.key)))
				.map((e) => ({
					id: e.id,
					season: e.season,
					start: e.startedOn,
					end: e.finishedOn,
					status: e.status,
					who: whoOf(e.viewers.map((v) => v.user)),
					ratings: Object.fromEntries(e.viewers.map((v) => [v.user.key, v.rating]))
				}))
		}))
		.sort((a, b) => b.entries[0].start.localeCompare(a.entries[0].start));
}
