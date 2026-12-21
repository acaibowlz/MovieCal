import { people } from '#lib/server/entries.ts';
import { allWatchlist } from '#lib/server/watchlist.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	people: people(),
	me: { key: locals.user!.key, name: locals.user!.name },
	list: await allWatchlist()
});
