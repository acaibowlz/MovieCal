import { people } from '#lib/server/access.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	people: people(locals.user!),
	me: { key: locals.user!.key, name: locals.user!.name }
});
