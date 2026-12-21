import { people } from '#lib/server/entries.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	people: people(),
	me: { key: locals.user!.key, name: locals.user!.name }
});
