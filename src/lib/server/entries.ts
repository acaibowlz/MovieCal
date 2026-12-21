import { and, count, eq, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { db } from './db';
import { entries, entryViewers, titles, type User } from './db/schema';
import { fullDetails, type TitleDetails } from './tmdb';
import { circleOf, visibleTo } from './access';
import { upsertUser } from './auth';
import { isValidDate, type CalEntry, type Status, type Stretch } from '#lib/calendar.ts';
import type { AllowedUser } from '#lib/allowedUsers.ts';

/** Make sure these people have a users row, even if one hasn't signed in yet. */
async function ensureUsers(allowed: AllowedUser[]): Promise<User[]> {
	const rows: User[] = [];
	for (const u of allowed) rows.push(await upsertUser(u));
	return rows;
}

/**
 * Entries overlapping [from, to] (dates as YYYY-MM-DD) that `viewer` may see, for a view: a person
 * (incl. their Together entries) or 'together'.
 */
export async function entriesInRange(
	from: string,
	to: string,
	who: string,
	viewer: User
): Promise<CalEntry[]> {
	const rows = await db.query.entries.findMany({
		where: and(
			visibleTo(viewer),
			lte(entries.startedOn, to),
			or(gte(entries.finishedOn, from), isNull(entries.finishedOn))
		),
		with: { title: true, viewers: { with: { user: true } } },
		orderBy: [entries.startedOn, entries.id]
	});

	// a person's view includes what they watched together; the Together view only joint entries
	const mine = rows.filter((r) => {
		const entryWho = whoOf(r.viewers.map((v) => v.user));
		return who === 'together' ? entryWho === 'together' : r.viewers.some((v) => v.user.key === who);
	});
	const titleIds = [...new Set(mine.map((r) => r.titleId))];
	const counts = titleIds.length
		? await db
				.select({ titleId: entries.titleId, n: count() })
				.from(entries)
				.where(and(inArray(entries.titleId, titleIds), visibleTo(viewer)))
				.groupBy(entries.titleId)
		: [];
	const timesLogged = new Map(counts.map((c) => [c.titleId, c.n]));

	// every stretch of each shown season (by the same people), for "resumed" labels and history
	const tvTitleIds = [...new Set(mine.filter((r) => r.title.kind === 'tv').map((r) => r.titleId))];
	const allTv = tvTitleIds.length
		? await db.query.entries.findMany({
				where: and(inArray(entries.titleId, tvTitleIds), visibleTo(viewer)),
				with: { viewers: { with: { user: true } } },
				orderBy: [entries.startedOn, entries.id]
			})
		: [];
	const stretchKey = (r: { titleId: number; season: number | null; viewers: { user: User }[] }) =>
		`${r.titleId}:${r.season}:${whoOf(r.viewers.map((v) => v.user))}`;
	const stretches = new Map<string, Stretch[]>();
	for (const r of allTv) {
		const k = stretchKey(r);
		if (!stretches.has(k)) stretches.set(k, []);
		stretches.get(k)!.push({ id: r.id, start: r.startedOn, end: r.finishedOn, status: r.status });
	}
	// times a season was watched: a stretch that resumes after a pause is the same watch
	const seasonWatches = new Map<string, number>();
	for (const [k, list] of stretches) {
		const season = k.split(':').slice(0, 2).join(':'); // titleId:season, any people
		const watches = list.filter((x, i) => i === 0 || list[i - 1].status !== 'paused').length;
		seasonWatches.set(season, (seasonWatches.get(season) ?? 0) + watches);
	}

	return mine.map((r) => {
		const own = r.title.kind === 'tv' ? (stretches.get(stretchKey(r)) ?? []) : [];
		return {
			id: r.id,
			tmdbId: r.title.tmdbId!, // every logged title is from TMDB
			titleId: r.titleId,
			kind: r.title.kind,
			title: r.title.title,
			yearLabel: r.title.yearLabel,
			posterPath: r.title.posterPath,
			runtime: (r.season && r.title.seasonRuntimes?.[r.season - 1]) || r.title.runtime,
			credit: r.title.credit,
			seasons: r.title.seasonEpisodes?.length ?? null,
			episodes: r.season ? r.title.seasonEpisodes?.[r.season - 1] || null : null,
			season: r.season,
			start: r.startedOn,
			end: r.finishedOn,
			status: r.status,
			stretches: own,
			part: Math.max(1, own.findIndex((x) => x.id === r.id) + 1),
			who: whoOf(r.viewers.map((v) => v.user)),
			ratings: Object.fromEntries(r.viewers.map((v) => [v.user.key, v.rating])),
			notes: Object.fromEntries(r.viewers.map((v) => [v.user.key, v.note])),
			timesLogged:
				(r.title.kind === 'tv'
					? seasonWatches.get(`${r.titleId}:${r.season}`)
					: timesLogged.get(r.titleId)) ?? 1
		};
	});
}

export const whoOf = (viewers: Pick<User, 'key'>[]) =>
	viewers.length > 1 ? 'together' : (viewers[0]?.key ?? '');

export type SaveInput = {
	id?: number;
	tmdbId: number;
	kind: 'movie' | 'tv';
	season?: number | null;
	start: string;
	end?: string | null;
	/** tv only: watching / paused / dropped / finished (films are always finished) */
	status?: Status;
	who: string;
	ratings?: Record<string, number | null>;
	notes?: Record<string, string | null>;
};

export class InputError extends Error {}

/** Creates or updates an entry of `by`'s circle, caching the title from TMDB. Returns the entry id. */
export async function saveEntry(input: SaveInput, by: User): Promise<number> {
	if (input.kind !== 'movie' && input.kind !== 'tv') throw new InputError('Unknown kind');
	if (!isValidDate(input.start)) throw new InputError('Invalid start date');

	const everyone = await ensureUsers(circleOf(by));
	const viewers = input.who === 'together' ? everyone : everyone.filter((u) => u.key === input.who);
	if (!viewers.length || (input.who === 'together' && viewers.length < 2))
		throw new InputError('Unknown person');

	if (!Number.isInteger(input.tmdbId)) throw new InputError('Missing title');
	const info = await fullDetails(input.kind, input.tmdbId);
	let season: number | null = null;
	let end: string | null = input.start;
	let status: Status = 'finished';
	if (input.kind === 'tv') {
		season = Number(input.season);
		const seasons = info.seasonEpisodes?.length ?? 0;
		if (!Number.isInteger(season) || season < 1 || (seasons && season > seasons))
			throw new InputError('Invalid season');
		status = input.status ?? (input.end ? 'finished' : 'watching');
		if (!['watching', 'paused', 'dropped', 'finished'].includes(status))
			throw new InputError('Unknown status');
		end = status === 'watching' ? null : (input.end ?? null);
		if (status !== 'watching' && !end) throw new InputError('Pick the day you stopped');
		if (end !== null && (!isValidDate(end) || end < input.start))
			throw new InputError('End date is before the start');
	}

	const rating = (key: string) => {
		// series: rated when finished or dropped, not while watching or paused
		if (status === 'watching' || status === 'paused') return null;
		const r = input.ratings?.[key];
		return Number.isInteger(r) && (r as number) >= 1 && (r as number) <= 10 ? (r as number) : null;
	};
	const note = (key: string) => input.notes?.[key]?.trim().slice(0, 2000) || null;

	return db.transaction(async (tx) => {
		const title = await upsertTitle(tx, info);

		const values = { titleId: title.id, season, startedOn: input.start, finishedOn: end, status };
		let id = input.id;
		if (id) {
			const updated = await tx
				.update(entries)
				.set({ ...values, updatedAt: sql`now()` })
				.where(and(eq(entries.id, id), visibleTo(by)))
				.returning({ id: entries.id });
			if (!updated.length) throw new InputError('Entry not found');
			await tx.delete(entryViewers).where(eq(entryViewers.entryId, id));
		} else {
			[{ id }] = await tx
				.insert(entries)
				.values({ ...values, createdBy: by.id })
				.returning({ id: entries.id });
		}
		await tx.insert(entryViewers).values(
			viewers.map((u) => ({
				entryId: id,
				userId: u.id,
				rating: rating(u.key),
				note: note(u.key)
			}))
		);
		return id;
	});
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Stores (or refreshes) a TMDB title locally and returns its row id. */
export async function upsertTitle(tx: Tx, info: TitleDetails): Promise<{ id: number }> {
	const [title] = await tx
		.insert(titles)
		.values(info)
		.onConflictDoUpdate({
			target: [titles.tmdbId, titles.kind],
			set: { ...info, updatedAt: sql`now()` }
		})
		.returning({ id: titles.id });
	return title;
}

/** Deletes an entry `by` may change; false if there is none with this id. */
export async function deleteEntry(id: number, by: User): Promise<boolean> {
	const gone = await db
		.delete(entries)
		.where(and(eq(entries.id, id), visibleTo(by)))
		.returning({ id: entries.id });
	return gone.length > 0;
}
