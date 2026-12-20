import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ TMDB_READ_TOKEN: 'test' }));

// fake TMDB: 3 pages of 20; every 4th hit is a person (filtered out)
const PAGES = 3;
function fakeFetch(input: string | URL) {
	const url = new URL(String(input));
	const path = url.pathname.replace('/3', '');
	if (path === '/search/multi') {
		const page = Number(url.searchParams.get('page'));
		const results = Array.from({ length: 20 }, (_, i) => {
			const id = (page - 1) * 20 + i + 1;
			return { id, media_type: id % 4 === 0 ? 'person' : id % 2 ? 'movie' : 'tv' };
		});
		return Response.json({ results, total_pages: PAGES });
	}
	const [, kind, id] = path.split('/');
	return Response.json(
		kind === 'movie'
			? { id: Number(id), title: `Film ${id}`, release_date: '2020-01-01', credits: { crew: [] } }
			: { id: Number(id), name: `Show ${id}`, first_air_date: '2020-01-01', seasons: [] }
	);
}

describe('search chunks', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('returns 7 at a time across TMDB pages with one request per page, then says when it ends', async () => {
		const spy = vi.fn(fakeFetch);
		vi.stubGlobal('fetch', spy);
		const { search } = await import('./tmdb');
		// 60 raw hits, 15 are people → 45 films / series
		const a = await search('q', 0, 7);
		const b = await search('q', 7, 7);
		const last = await search('q', 42, 7);
		expect(a.results.map((r) => r.tmdbId)).toEqual([1, 2, 3, 5, 6, 7, 9]);
		expect(b.results[0].tmdbId).toBe(10);
		expect(a.more && b.more).toBe(true);
		expect(last.results).toHaveLength(3);
		expect(last.more).toBe(false);
		// only search pages are requested (3 pages, each once); no per-title details
		const paths = spy.mock.calls.map(([u]) => new URL(String(u)).pathname);
		expect(paths.every((p) => p.endsWith('/search/multi'))).toBe(true);
		expect(paths).toHaveLength(3);
	});
});
