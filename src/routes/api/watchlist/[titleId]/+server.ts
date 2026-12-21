import { json } from '@sveltejs/kit';
import { InputError } from '#lib/server/entries.ts';
import { removeFromWatchlist, setWatchlistSeason } from '#lib/server/watchlist.ts';
import type { RequestHandler } from './$types';

/** Chooses the season of a listed series: { season: number | null }. */
export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const titleId = Number(params.titleId);
	if (!Number.isInteger(titleId)) return json({ error: 'Unknown title' }, { status: 400 });
	try {
		const body = (await request.json()) as { season?: unknown };
		await setWatchlistSeason(titleId, body.season, locals.user!);
		return new Response(null, { status: 204 });
	} catch (e) {
		if (e instanceof InputError) return json({ error: e.message }, { status: 400 });
		throw e;
	}
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	const titleId = Number(params.titleId);
	if (!Number.isInteger(titleId)) return json({ error: 'Unknown title' }, { status: 400 });
	await removeFromWatchlist(titleId, locals.user!);
	return new Response(null, { status: 204 });
};
