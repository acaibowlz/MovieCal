import { and, asc, count, eq, inArray, max } from 'drizzle-orm';
import { circleKeys, circleOf, isAllowed } from './access';
import { db } from './db';
import { entries, entryViewers, rankings, users, type User } from './db/schema';
import { details } from './tmdb';
import { InputError, upsertTitle } from './entries';
import { upsertUser } from './auth';
import type { RankItem } from '#lib/people.ts';

export const MAX_RANK = 10;

// ---- public share link: /top/<token>, one per person, turned off by clearing the token

/** The person's share token, creating one if they have none. */
export async function enableShare(userId: number): Promise<string> {
	const [u] = await db.select({ t: users.shareToken }).from(users).where(eq(users.id, userId));
	if (u?.t) return u.t;
	const bytes = crypto.getRandomValues(new Uint8Array(12));
	const token = Buffer.from(bytes).toString('base64url');
	await db.update(users).set({ shareToken: token }).where(eq(users.id, userId));
	return token;
}

export async function disableShare(userId: number) {
	await db.update(users).set({ shareToken: null }).where(eq(users.id, userId));
}

export async function shareTokenOf(userId: number): Promise<string | null> {
	const [u] = await db.select({ t: users.shareToken }).from(users).where(eq(users.id, userId));
	return u?.t ?? null;
}

/** What the public page shows: the name, films, and when this person last watched each. */
export async function sharedRanking(token: string) {
	if (!/^[\w-]{8,64}$/.test(token)) return null;
	const user = await db.query.users.findFirst({ where: eq(users.shareToken, token) });
	if (!user || !isAllowed(user)) return null;
	const rows = await db.query.rankings.findMany({
		where: eq(rankings.userId, user.id),
		with: { title: true },
		orderBy: [asc(rankings.position)]
	});
	const titleIds = rows.map((r) => r.titleId);
	const seen = titleIds.length
		? await db
				.select({ titleId: entries.titleId, last: max(entries.startedOn), n: count() })
				.from(entries)
				.innerJoin(entryViewers, eq(entryViewers.entryId, entries.id))
				.where(and(eq(entryViewers.userId, user.id), inArray(entries.titleId, titleIds)))
				.groupBy(entries.titleId)
		: [];
	const seenOf = new Map(seen.map((s) => [s.titleId, s]));
	return {
		name: user.name,
		key: user.key,
		list: rows.map((r) => ({
			tmdbId: r.title.tmdbId,
			title: r.title.title,
			yearLabel: r.title.yearLabel,
			posterPath: r.title.posterPath,
			credit: r.title.credit,
			runtime: r.title.runtime,
			lastSeen: seenOf.get(r.titleId)?.last ?? null,
			timesSeen: seenOf.get(r.titleId)?.n ?? 0
		}))
	};
}

/** The top 10 of everyone this person may see, keyed by person key, in rank order. */
export async function allRankings(viewer: User): Promise<Record<string, RankItem[]>> {
	const keys = circleKeys(viewer);
	const all = await db.query.rankings.findMany({
		with: { title: true, user: true },
		orderBy: [asc(rankings.position)]
	});
	const rows = all.filter((r) => keys.includes(r.user.key));
	// when each person last logged each ranked film
	const titleIds = [...new Set(rows.map((r) => r.titleId))];
	const seen = titleIds.length
		? await db
				.select({
					userId: entryViewers.userId,
					titleId: entries.titleId,
					last: max(entries.startedOn),
					n: count()
				})
				.from(entries)
				.innerJoin(entryViewers, eq(entryViewers.entryId, entries.id))
				.where(inArray(entries.titleId, titleIds))
				.groupBy(entryViewers.userId, entries.titleId)
		: [];
	const seenBy = new Map(seen.map((s) => [`${s.userId}:${s.titleId}`, s]));

	const out: Record<string, RankItem[]> = Object.fromEntries(keys.map((k) => [k, []]));
	for (const r of rows) {
		const s = seenBy.get(`${r.userId}:${r.titleId}`);
		out[r.user.key]?.push({
			tmdbId: r.title.tmdbId!, // rankings only hold TMDB films
			title: r.title.title,
			yearLabel: r.title.yearLabel,
			posterPath: r.title.posterPath,
			credit: r.title.credit,
			runtime: r.title.runtime,
			lastSeen: s?.last ?? null,
			timesSeen: s?.n ?? 0
		});
	}
	return out;
}

/** Replaces one person's list with the given TMDB film ids, in order. */
export async function saveRanking(by: User, tmdbIds: unknown): Promise<void> {
	if (!Array.isArray(tmdbIds) || tmdbIds.length > MAX_RANK)
		throw new InputError(`A ranking holds up to ${MAX_RANK} films`);
	if (!tmdbIds.every((id) => Number.isInteger(id))) throw new InputError('Invalid film');
	const ids = tmdbIds as number[];
	if (new Set(ids).size !== ids.length) throw new InputError('A film can only appear once');

	const person = circleOf(by).find((u) => u.key === by.key);
	if (!person) throw new InputError('Unknown person');

	// fetch details before the transaction so slow TMDB calls don't hold it open
	const infos = await Promise.all(ids.map((id) => details('movie', id)));
	const user = await upsertUser(person);

	await db.transaction(async (tx) => {
		await tx.delete(rankings).where(eq(rankings.userId, user.id));
		for (const [i, info] of infos.entries()) {
			const title = await upsertTitle(tx, info);
			await tx.insert(rankings).values({ userId: user.id, position: i + 1, titleId: title.id });
		}
	});
}
