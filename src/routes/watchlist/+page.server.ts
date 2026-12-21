import { people } from '#lib/server/access.ts';
import { allWatchlist } from '#lib/server/watchlist.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	people: people(locals.user!),
	me: { key: locals.user!.key, name: locals.user!.name },
	list: await allWatchlist(locals.user!)
});
