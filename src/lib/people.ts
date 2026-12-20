import type { CalEntry, Who } from './calendar';

export type Person = { key: string; name: string };

/** CSS color variable for a person key or 'together' (first person → --who-1, second → --who-2). */
export function whoColor(who: Who, people: Person[]) {
	if (who === 'together') return 'var(--who-together)';
	const i = people.findIndex((p) => p.key === who);
	return `var(--who-${i + 1})`;
}

export function whoLabel(who: Who, people: Person[]) {
	if (who === 'together') return 'Together';
	return people.find((p) => p.key === who)?.name ?? who;
}

/** Keys of the people who watched an entry. */
export const viewersOf = (e: Pick<CalEntry, 'who'>, people: Person[]) =>
	e.who === 'together' ? people.map((p) => p.key) : [e.who];

/** Wide still used behind series bars. */
export const backdropUrl = (path: string) => `https://image.tmdb.org/t/p/w780${path}`;

export const posterUrl = (path: string | null, size: 'w154' | 'w342' | 'w500' = 'w342') =>
	path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

/** One film in someone's top 10. */
export type RankItem = {
	tmdbId: number;
	title: string;
	yearLabel: string;
	posterPath: string | null;
	credit: string | null;
	runtime: number | null;
	/** from this person's own log (solo or together): latest watch date, YYYY-MM-DD */
	lastSeen: string | null;
	timesSeen: number;
};

/** A title as /api/search returns it. */
export type SearchResult = {
	tmdbId: number;
	kind: 'movie' | 'tv';
	title: string;
	yearLabel: string;
	posterPath: string | null;
	runtime: number | null;
	credit: string | null;
	seasonEpisodes: number[] | null;
};
