import type { CalEntry, Status, Who } from './calendar';

export type Person = { key: string; name: string };

/** CSS color variable for a person key or 'together' (first person → --who-1, second → --who-2). */
export function whoColor(who: Who, people: Person[]) {
	if (who === 'together') return 'var(--who-together)';
	const i = people.findIndex((p) => p.key === who);
	return `var(--who-${i + 1})`;
}

/** The dot on a poster; none in a diary of one person. */
export const whoDot = (who: Who, people: Person[]) =>
	people.length > 1 ? whoColor(who, people) : undefined;

/** " (Together)" after a title in messages; empty in a diary of one person. */
export const whoSuffix = (who: Who, people: Person[]) =>
	people.length > 1 ? ` (${whoLabel(who, people)})` : '';

export function whoLabel(who: Who, people: Person[]) {
	if (who === 'together') return 'Together';
	return people.find((p) => p.key === who)?.name ?? who;
}

/** Keys of the people who watched an entry. */
export const viewersOf = (e: Pick<CalEntry, 'who'>, people: Person[]) =>
	e.who === 'together' ? people.map((p) => p.key) : [e.who];

/** Full link for a TMDB poster path ("/abc.jpg"). */
export const posterUrl = (path: string | null, size: 'w154' | 'w342' | 'w500' = 'w342') =>
	path && `https://image.tmdb.org/t/p/${size}${path}`;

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

/** One title on the watchlist. */
export type WatchItem = {
	titleId: number;
	tmdbId: number;
	kind: 'movie' | 'tv';
	title: string;
	yearLabel: string;
	posterPath: string | null;
	credit: string | null;
	runtime: number | null;
	seasons: number | null;
	/** tv only: the season to watch; null = any */
	season: number | null;
	/** tv only: episodes in that season, or in the whole show */
	episodes: number | null;
	/** person key */
	addedBy: string;
	/** ISO timestamp; shown as a date in the viewer's own time zone */
	addedAt: string;
};

/** A logged title and every time it was watched, newest first. */
export type WatchedTitle = {
	titleId: number;
	kind: 'movie' | 'tv';
	title: string;
	yearLabel: string;
	posterPath: string | null;
	entries: {
		id: number;
		season: number | null;
		start: string;
		end: string | null;
		status: Status;
		who: Who;
		ratings: Record<string, number | null>;
	}[];
};

/** A search result as the dropdown first shows it; details load per visible row. */
export type SearchHit = {
	tmdbId: number;
	kind: 'movie' | 'tv';
	title: string;
	yearLabel: string;
	posterPath: string | null;
};

/** A title with its details, as /api/title returns it (and what a pick hands over). */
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
