import { json } from '@sveltejs/kit';
import { details } from '#lib/server/tmdb.ts';
import type { RequestHandler } from './$types';

/** One title's details (director / runtime, network / seasons): ?kind=movie|tv&id=<tmdb id>. */
export const GET: RequestHandler = async ({ url, setHeaders }) => {
	const kind = url.searchParams.get('kind');
	const id = Number(url.searchParams.get('id'));
	if ((kind !== 'movie' && kind !== 'tv') || !Number.isInteger(id) || id < 1)
		return json({ error: 'Unknown title' }, { status: 400 });
	try {
		const value = await details(kind, id);
		setHeaders({ 'cache-control': 'private, max-age=3600' });
		return json(value);
	} catch (e) {
		console.error(e);
		return json({ error: 'Title details are unavailable right now' }, { status: 502 });
	}
};
