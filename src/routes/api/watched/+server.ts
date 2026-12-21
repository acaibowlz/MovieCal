import { json } from '@sveltejs/kit';
import { searchWatched } from '#lib/server/watched.ts';
import type { RequestHandler } from './$types';

/** Logged titles matching ?q=, with every time they were watched. */
export const GET: RequestHandler = async ({ url, locals }) => {
	const q = url.searchParams.get('q')?.trim().slice(0, 200) ?? '';
	if (q.length < 2) return json({ results: [] });
	try {
		return json({ results: await searchWatched(q, locals.user!) });
	} catch (e) {
		console.error(e);
		return json({ error: 'Search is unavailable right now' }, { status: 502 });
	}
};
