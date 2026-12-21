import { json } from '@sveltejs/kit';
import { InputError } from '#lib/server/entries.ts';
import { allRankings, saveRanking } from '#lib/server/rankings.ts';
import type { RequestHandler } from './$types';

/** Saves the signed-in person's own top 10: { tmdbIds: number[] } in rank order. */
export const PUT: RequestHandler = async ({ request, locals }) => {
	try {
		const body = (await request.json()) as { tmdbIds?: unknown };
		await saveRanking(locals.user!, body.tmdbIds);
		// send the saved list back so new rows get their "last seen" info
		const list = (await allRankings(locals.user!))[locals.user!.key] ?? [];
		return json({ list });
	} catch (e) {
		if (e instanceof InputError) return json({ error: e.message }, { status: 400 });
		throw e;
	}
};
