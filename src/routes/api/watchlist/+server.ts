import { json } from '@sveltejs/kit';
import { InputError } from '#lib/server/entries.ts';
import { addToWatchlist } from '#lib/server/watchlist.ts';
import type { RequestHandler } from './$types';

/** Puts a TMDB title on the person's watchlist: { kind, tmdbId }. */
export const POST: RequestHandler = async ({ request, locals }) => {
	try {
		const body = (await request.json()) as { kind?: unknown; tmdbId?: unknown };
		await addToWatchlist(body.kind, body.tmdbId, locals.user!);
		return new Response(null, { status: 204 });
	} catch (e) {
		if (e instanceof InputError) return json({ error: e.message }, { status: 400 });
		throw e;
	}
};
