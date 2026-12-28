import { json } from '@sveltejs/kit';
import { removeFromWatchlist } from '#lib/server/watchlist.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = async ({ params, locals }) => {
	const titleId = Number(params.titleId);
	if (!Number.isInteger(titleId)) return json({ error: 'Unknown title' }, { status: 400 });
	await removeFromWatchlist(titleId, locals.user!);
	return new Response(null, { status: 204 });
};
