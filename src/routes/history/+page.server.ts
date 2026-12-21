import { people, whoOptions } from '#lib/server/access.ts';
import { entriesInRange } from '#lib/server/entries.ts';
import { iso } from '#lib/calendar.ts';
import type { PageServerLoad } from './$types';

const KINDS = ['all', 'movie', 'tv'] as const;

/** History: one year at a time, newest first. Person filter shares the calendar's last choice. */
export const load: PageServerLoad = async ({ url, cookies, locals }) => {
	const user = locals.user!;
	let saved: { who?: string } = {};
	try {
		saved = JSON.parse(cookies.get('mc-view') ?? '{}') as typeof saved;
	} catch {
		/* ignore a malformed cookie */
	}
	const options = whoOptions(user);
	const who =
		[url.searchParams.get('who'), saved.who].find((w) => !!w && options.includes(w)) ?? user.key;
	const kindParam = url.searchParams.get('kind');
	const kind = KINDS.find((k) => k === kindParam) ?? 'all';

	const today = iso(new Date());
	const thisYear = Number(today.slice(0, 4));
	const y = Number(url.searchParams.get('year'));
	const year = Number.isInteger(y) && y >= 1900 && y <= thisYear ? y : thisYear;

	// listed under the day they started; a season that runs into the next year stays in this one
	const entries = (await entriesInRange(`${year}-01-01`, `${year}-12-31`, who, user))
		.filter((e) => e.start.startsWith(`${year}-`))
		.filter((e) => kind === 'all' || e.kind === kind)
		.sort((a, b) => b.start.localeCompare(a.start) || b.id - a.id);

	return {
		who,
		kind,
		year,
		thisYear,
		today,
		entries,
		people: people(user),
		me: { key: user.key, name: user.name }
	};
};
