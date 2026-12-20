import { asc, eq } from 'drizzle-orm';
import { db } from './db';
import { rankings } from './db/schema';
import { details } from './tmdb';
import { InputError, upsertTitle } from './entries';
import { upsertUser } from './auth';
import { ALLOWED_USERS } from '$app/env/private';
import type { RankItem } from '#lib/people.ts';

export const MAX_RANK = 10;

/** Both people's top 10, keyed by person key, in rank order. */
export async function allRankings(): Promise<Record<string, RankItem[]>> {
	const rows = await db.query.rankings.findMany({
		with: { title: true, user: true },
		orderBy: [asc(rankings.position)]
	});
	const out: Record<string, RankItem[]> = Object.fromEntries(ALLOWED_USERS.map((u) => [u.key, []]));
	for (const r of rows) {
		out[r.user.key]?.push({
			tmdbId: r.title.tmdbId,
			title: r.title.title,
			yearLabel: r.title.yearLabel,
			posterPath: r.title.posterPath,
			credit: r.title.credit,
			runtime: r.title.runtime
		});
	}
	return out;
}

/** Replaces one person's list with the given TMDB film ids, in order. */
export async function saveRanking(userKey: string, tmdbIds: unknown): Promise<void> {
	if (!Array.isArray(tmdbIds) || tmdbIds.length > MAX_RANK)
		throw new InputError(`A ranking holds up to ${MAX_RANK} films`);
	if (!tmdbIds.every((id) => Number.isInteger(id))) throw new InputError('Invalid film');
	const ids = tmdbIds as number[];
	if (new Set(ids).size !== ids.length) throw new InputError('A film can only appear once');

	const person = ALLOWED_USERS.find((u) => u.key === userKey);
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
