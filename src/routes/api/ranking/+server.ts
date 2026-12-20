import { json } from '@sveltejs/kit';
import { InputError } from '#lib/server/entries.ts';
import { saveRanking } from '#lib/server/rankings.ts';
import type { RequestHandler } from './$types';

/** Saves the signed-in person's own top 10: { tmdbIds: number[] } in rank order. */
export const PUT: RequestHandler = async ({ request, locals }) => {
	try {
		const body = (await request.json()) as { tmdbIds?: unknown };
		await saveRanking(locals.user!.key, body.tmdbIds);
		return json({ ok: true });
	} catch (e) {
		if (e instanceof InputError) return json({ error: e.message }, { status: 400 });
		throw e;
	}
};
