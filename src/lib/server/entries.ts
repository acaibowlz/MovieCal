import { and, count, eq, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { db } from './db';
import { entries, entryViewers, titles, type User } from './db/schema';
import { fullDetails, type TitleDetails } from './tmdb';
import { upsertUser } from './auth';
import { isValidDate, type CalEntry, type Status, type Stretch } from '#lib/calendar.ts';
import { ALLOWED_USERS } from '$app/env/private';

export type Person = { key: string; name: string };

/** The two people, in ALLOWED_USERS order (that order sets their colors). */
export function people(): Person[] {
	return ALLOWED_USERS.map(({ key, name }) => ({ key, name }));
}

/** Make sure both allowed people have a users row, even if one hasn't signed in yet. */
async function ensureUsers(): Promise<User[]> {
	const rows: User[] = [];
	for (const u of ALLOWED_USERS) rows.push(await upsertUser(u));
	return rows;
}

/** Entries overlapping [from, to] (dates as YYYY-MM-DD) for a view: a person (incl. their Together entries) or 'together'. */
export async function entriesInRange(from: string, to: string, who: string): Promise<CalEntry[]> {
	const rows = await db.query.entries.findMany({
		where: and(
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
				.where(inArray(entries.titleId, titleIds))
				.groupBy(entries.titleId)
		: [];
	const timesLogged = new Map(counts.map((c) => [c.titleId, c.n]));

	// every stretch of each shown season (by the same people), for "resumed" labels and history
	const tvTitleIds = [...new Set(mine.filter((r) => r.title.kind === 'tv').map((r) => r.titleId))];
	const allTv = tvTitleIds.length
		? await db.query.entries.findMany({
				where: inArray(entries.titleId, tvTitleIds),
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
			tmdbId: r.title.tmdbId,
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

/** A title typed in by hand when TMDB doesn't have it. */
export type ManualTitle = {
	title: string;
	year?: string;
	/** full https:// link to a poster image */
	posterUrl?: string | null;
	/** tv: how many seasons */
	seasons?: number | null;
	/** movie: runtime in minutes */
	runtime?: number | null;
	/** movie: director; tv: network */
	credit?: string | null;
};

export type SaveInput = {
	id?: number;
	/** a TMDB title; or leave it out and give `manual` (new / edited hand-entered title) or `titleId` */
	tmdbId?: number | null;
	titleId?: number | null;
	manual?: ManualTitle | null;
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

/** Creates or updates an entry, caching the title from TMDB. Returns the entry id. */
export async function saveEntry(input: SaveInput, by: User): Promise<number> {
	if (input.kind !== 'movie' && input.kind !== 'tv') throw new InputError('Unknown kind');
	if (!isValidDate(input.start)) throw new InputError('Invalid start date');

	const everyone = await ensureUsers();
	const viewers = input.who === 'together' ? everyone : everyone.filter((u) => u.key === input.who);
	if (!viewers.length || (input.who === 'together' && viewers.length < 2))
		throw new InputError('Unknown person');

	const source = await resolveTitle(input);
	const info = source.info;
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
		const title = await saveTitle(tx, source);

		const values = { titleId: title.id, season, startedOn: input.start, finishedOn: end, status };
		let id = input.id;
		if (id) {
			const updated = await tx
				.update(entries)
				.set({ ...values, updatedAt: sql`now()` })
				.where(eq(entries.id, id))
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
type TitleSource =
	| { from: 'tmdb'; info: TitleDetails }
	| { from: 'manual'; info: Omit<TitleDetails, 'tmdbId'>; titleId: number | null }
	| { from: 'existing'; info: Pick<TitleDetails, 'seasonEpisodes'>; titleId: number };

const MAX_SEASONS = 100;

/** Where the entry's title comes from: TMDB, a hand-entered title, or one already saved. */
async function resolveTitle(input: SaveInput): Promise<TitleSource> {
	if (Number.isInteger(input.tmdbId))
		return { from: 'tmdb', info: await fullDetails(input.kind, input.tmdbId!) };

	const existing = Number.isInteger(input.titleId)
		? await db.query.titles.findFirst({ where: eq(titles.id, input.titleId!) })
		: undefined;
	if (input.titleId != null && !existing) throw new InputError('Title not found');
	if (existing && existing.kind !== input.kind) throw new InputError('Title type mismatch');

	if (!input.manual) {
		// e.g. pause / resume of a saved title: reuse it unchanged
		if (!existing) throw new InputError('Missing title');
		return { from: 'existing', info: existing, titleId: existing.id };
	}
	if (existing && existing.tmdbId !== null) throw new InputError('TMDB titles cannot be edited');

	const m = input.manual;
	const name = String(m.title ?? '').trim();
	if (!name || name.length > 200) throw new InputError('Enter a title');
	const year = String(m.year ?? '')
		.trim()
		.replace(/\s*-\s*/g, '–'); // accept 2019-2023 for 2019–2023
	if (year && !/^\d{4}(–(\d{4})?)?$/.test(year))
		throw new InputError('Year looks like 2024 or 2019–2023');
	const posterUrl = String(m.posterUrl ?? '').trim();
	if (posterUrl) {
		let ok = false;
		try {
			ok = posterUrl.length <= 2000 && ['https:', 'http:'].includes(new URL(posterUrl).protocol);
		} catch {
			/* not a URL */
		}
		if (!ok) throw new InputError('Poster link must be a web address (https://…)');
	}
	const credit =
		String(m.credit ?? '')
			.trim()
			.slice(0, 100) || null;
	let seasonEpisodes: number[] | null = null;
	let runtime: number | null = null;
	if (input.kind === 'tv') {
		const n = Number(m.seasons ?? 1);
		if (!Number.isInteger(n) || n < 1 || n > MAX_SEASONS)
			throw new InputError('Invalid number of seasons');
		seasonEpisodes = Array<number>(n).fill(0); // episode counts unknown
	} else if (m.runtime != null && String(m.runtime) !== '') {
		runtime = Number(m.runtime);
		if (!Number.isInteger(runtime) || runtime < 1 || runtime > 1000)
			throw new InputError('Invalid runtime');
	}
	return {
		from: 'manual',
		titleId: existing?.id ?? null,
		info: {
			kind: input.kind,
			title: name,
			yearLabel: year,
			firstYear: year ? Number(year.slice(0, 4)) : null,
			posterPath: posterUrl || null,
			runtime,
			credit,
			seasonEpisodes
		}
	};
}

async function saveTitle(tx: Tx, source: TitleSource): Promise<{ id: number }> {
	if (source.from === 'tmdb') return upsertTitle(tx, source.info);
	if (source.from === 'existing') return { id: source.titleId };
	const info = { ...source.info, tmdbId: null };
	// editing a hand-entered title, or logging one again with the same name + year: reuse it
	const id =
		source.titleId ??
		(
			await tx
				.select({ id: titles.id })
				.from(titles)
				.where(
					and(
						isNull(titles.tmdbId),
						eq(titles.kind, info.kind),
						sql`lower(${titles.title}) = lower(${info.title})`,
						eq(titles.yearLabel, info.yearLabel)
					)
				)
				.limit(1)
		)[0]?.id;
	if (id) {
		await tx
			.update(titles)
			.set({ ...info, updatedAt: sql`now()` })
			.where(eq(titles.id, id));
		return { id };
	}
	const [row] = await tx.insert(titles).values(info).returning({ id: titles.id });
	return row;
}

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

export async function deleteEntry(id: number) {
	await db.delete(entries).where(eq(entries.id, id));
}
