import { people } from '#lib/server/access.ts';
import { allRankings, shareTokenOf } from '#lib/server/rankings.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const everyone = people(locals.user!);
	const asked = url.searchParams.get('who');
	const who = everyone.some((p) => p.key === asked) ? asked! : locals.user!.key;
	return {
		who,
		people: everyone,
		me: { key: locals.user!.key, name: locals.user!.name },
		rankings: await allRankings(locals.user!),
		shareToken: await shareTokenOf(locals.user!.id)
	};
};
