import { entriesInRange, people } from '#lib/server/entries.ts';
import { iso, isValidDate, parse, viewRange, type View } from '#lib/calendar.ts';
import type { PageServerLoad } from './$types';

const VIEWS: View[] = ['week', 'month', 'year'];
const COOKIE = 'mc-view';

export const load: PageServerLoad = async ({ url, cookies, locals }) => {
	let saved: { view?: string; who?: string } = {};
	try {
		saved = JSON.parse(cookies.get(COOKIE) ?? '{}') as typeof saved;
	} catch {
		/* ignore a malformed cookie */
	}

	const everyone = people();
	const whoOptions = [...everyone.map((p) => p.key), 'together'];
	const pick = <T extends string>(
		options: readonly T[],
		...candidates: (string | null | undefined)[]
	) => candidates.find((c): c is T => !!c && options.includes(c as T));

	// URL wins; otherwise the last view used on this browser; otherwise month view of the signed-in person.
	const view = pick(VIEWS, url.searchParams.get('view'), saved.view) ?? 'month';
	const who = pick(whoOptions, url.searchParams.get('who'), saved.who) ?? locals.user!.key;
	const today = iso(new Date());
	const dateParam = url.searchParams.get('date');
	const date = isValidDate(dateParam) ? dateParam : today;

	cookies.set(COOKIE, JSON.stringify({ view, who }), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 60 * 60 * 24 * 365
	});

	const { from, to } = viewRange(view, parse(date));
	return {
		view,
		who,
		date,
		today,
		/** drawn in a hidden frame for the image export: no buttons, see exportImage.ts */
		exporting: url.searchParams.has('export'),
		people: everyone,
		me: { key: locals.user!.key, name: locals.user!.name },
		entries: await entriesInRange(iso(from), iso(to), who)
	};
};
