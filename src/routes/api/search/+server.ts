import { json } from '@sveltejs/kit';
import { search } from '#lib/server/tmdb.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const q = url.searchParams.get('q')?.trim() ?? '';
	if (q.length < 2) return json({ results: [], more: false });
	const offset = Math.max(0, Math.min(500, Number(url.searchParams.get('offset')) || 0));
	try {
		return json(await search(q, offset, 7));
	} catch (e) {
		console.error(e);
		return json({ error: 'Search is unavailable right now' }, { status: 502 });
	}
};
