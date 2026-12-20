import { TMDB_READ_TOKEN } from '$app/env/private';

const API = 'https://api.themoviedb.org/3';

export type TitleDetails = {
	tmdbId: number;
	kind: 'movie' | 'tv';
	title: string;
	yearLabel: string;
	firstYear: number | null;
	posterPath: string | null;
	runtime: number | null; // movie runtime / typical episode runtime
	credit: string | null; // movie director / tv network
	seasonEpisodes: number[] | null; // tv: episodes per season, index 0 = season 1
};

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
	const url = new URL(API + path);
	for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
	const res = await fetch(url, {
		headers: { Authorization: `Bearer ${TMDB_READ_TOKEN}`, accept: 'application/json' }
	});
	if (!res.ok) throw new Error(`TMDB ${path} → ${res.status}`);
	return res.json() as Promise<T>;
}

// Details rarely change; keep them for a day so search-as-you-type stays cheap.
const cache = new Map<string, { at: number; value: TitleDetails }>();
const DAY = 864e5;

const year = (date?: string | null) => (date ? Number(date.slice(0, 4)) || null : null);

type MovieResponse = {
	id: number;
	title: string;
	release_date?: string;
	poster_path: string | null;
	runtime: number | null;
	credits?: { crew: { job: string; name: string }[] };
};
type TvResponse = {
	id: number;
	name: string;
	first_air_date?: string;
	last_air_date?: string;
	status?: string;
	poster_path: string | null;
	episode_run_time?: number[];
	last_episode_to_air?: { runtime?: number | null } | null;
	networks?: { name: string }[];
	seasons?: { season_number: number; episode_count: number }[];
};

export async function details(kind: 'movie' | 'tv', tmdbId: number): Promise<TitleDetails> {
	const key = `${kind}:${tmdbId}`;
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < DAY) return hit.value;

	let value: TitleDetails;
	if (kind === 'movie') {
		const m = await tmdb<MovieResponse>(`/movie/${tmdbId}`, { append_to_response: 'credits' });
		const y = year(m.release_date);
		value = {
			tmdbId: m.id,
			kind,
			title: m.title,
			yearLabel: y ? String(y) : '',
			firstYear: y,
			posterPath: m.poster_path,
			runtime: m.runtime || null,
			credit: m.credits?.crew.find((c) => c.job === 'Director')?.name ?? null,
			seasonEpisodes: null
		};
	} else {
		const t = await tmdb<TvResponse>(`/tv/${tmdbId}`);
		const first = year(t.first_air_date);
		const last = year(t.last_air_date);
		const ended = t.status === 'Ended' || t.status === 'Canceled';
		const yearLabel = !first
			? ''
			: !ended
				? `${first}–`
				: !last || last === first
					? `${first}`
					: `${first}–${last}`;
		const seasons = (t.seasons ?? [])
			.filter((s) => s.season_number > 0)
			.sort((a, b) => a.season_number - b.season_number);
		value = {
			tmdbId: t.id,
			kind,
			title: t.name,
			yearLabel,
			firstYear: first,
			posterPath: t.poster_path,
			runtime: t.episode_run_time?.[0] || t.last_episode_to_air?.runtime || null,
			credit: t.networks?.[0]?.name ?? null,
			seasonEpisodes: seasons.map((s) => s.episode_count)
		};
	}
	cache.set(key, { at: Date.now(), value });
	return value;
}

type MultiResult = { id: number; media_type: 'movie' | 'tv' | 'person'; popularity?: number };

// TMDB pages hold 20 results (people included); keep fetched pages briefly so the next chunk is cheap
const pageCache = new Map<string, { at: number; hits: MultiResult[]; totalPages: number }>();
const PAGE_TTL = 10 * 60e3;

async function searchPage(query: string, page: number) {
	const key = `${query.toLowerCase()}|${page}`;
	const hit = pageCache.get(key);
	if (hit && Date.now() - hit.at < PAGE_TTL) return hit;
	const r = await tmdb<{ results: MultiResult[]; total_pages: number }>('/search/multi', {
		query,
		include_adult: 'false',
		page: String(page)
	});
	const value = {
		at: Date.now(),
		hits: r.results.filter((x) => x.media_type === 'movie' || x.media_type === 'tv'),
		totalPages: r.total_pages
	};
	if (pageCache.size > 500) pageCache.clear();
	pageCache.set(key, value);
	return value;
}

const MAX_PAGES = 10; // 200 raw results is plenty for a title search

/**
 * Films and series matching the query, `limit` at a time starting at `offset`, with the details
 * the dropdown shows. `more` says whether another chunk exists.
 */
export async function search(
	query: string,
	offset = 0,
	limit = 7
): Promise<{ results: TitleDetails[]; more: boolean }> {
	const hits: MultiResult[] = [];
	let page = 1;
	let totalPages = 1;
	// gather films / series until this chunk (plus one, to know if there's more) is covered
	while (hits.length <= offset + limit && page <= Math.min(totalPages, MAX_PAGES)) {
		const r = await searchPage(query, page);
		totalPages = r.totalPages;
		hits.push(...r.hits);
		page++;
	}
	const seen = new Set<string>();
	const unique = hits.filter((h) => {
		const k = `${h.media_type}:${h.id}`;
		return seen.has(k) ? false : (seen.add(k), true);
	});
	const chunk = unique.slice(offset, offset + limit);
	const settled = await Promise.allSettled(
		chunk.map((r) => details(r.media_type as 'movie' | 'tv', r.id))
	);
	return {
		results: settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : [])),
		more: unique.length > offset + limit
	};
}
