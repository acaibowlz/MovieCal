import { error } from '@sveltejs/kit';
import { people } from '#lib/server/access.ts';
import { sharedRanking } from '#lib/server/rankings.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	const shared = await sharedRanking(params.token);
	if (!shared) error(404, 'This link is no longer shared');
	setHeaders({ 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
	return { ...shared, people: people(shared) };
};
