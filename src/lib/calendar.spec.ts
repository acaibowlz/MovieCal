import { describe, expect, it } from 'vitest';
import {
	barSegments,
	isValidDate,
	daysSpent,
	entryTitle,
	seasonCount,
	seasonsFinishedOn,
	spanLabel,
	packLanes,
	parse,
	stackOn,
	stars,
	viewRange,
	type CalEntry
} from './calendar';

const today = parse('2026-12-20');
const show = (id: number, start: string, end: string | null): CalEntry => ({
	id,
	tmdbId: id,
	titleId: id,
	kind: 'tv',
	title: `S${id}`,
	yearLabel: '2024',
	posterPath: null,
	runtime: 50,
	credit: null,
	episodes: 8,
	seasons: 1,
	season: 1,
	start,
	end,
	status: end ? 'finished' : 'watching',
	stretches: [],
	part: 1,
	who: 'together',
	ratings: {},
	notes: {},
	timesLogged: 1
});

describe('viewRange', () => {
	it('month grid starts on Monday and covers whole weeks', () => {
		const { from, to } = viewRange('month', parse('2026-12-10'));
		expect(from.getDay()).toBe(1);
		expect(to.getDay()).toBe(0);
		expect(from <= parse('2026-12-01') && to >= parse('2026-12-31')).toBe(true);
	});
	it('uses 6 rows when the month needs them', () => {
		const { from, to } = viewRange('month', parse('2026-08-01')); // Aug 2026 starts on Saturday
		expect((to.getTime() - from.getTime()) / 864e5 + 1).toBe(42);
	});
});

describe('packLanes', () => {
	it('puts overlapping spans on different lanes and reuses freed lanes', () => {
		const a = show(1, '2026-07-01', '2026-07-05');
		const b = show(2, '2026-07-03', '2026-07-08');
		const c = show(3, '2026-07-06', '2026-07-07');
		const lane = packLanes([a, b, c], today);
		expect(lane[1]).toBe(0);
		expect(lane[2]).toBe(1);
		expect(lane[3]).toBe(0);
	});
});

describe('barSegments', () => {
	it('splits a span at week edges and flags continuation', () => {
		const e = show(1, '2026-12-03', '2026-12-09');
		const lane = packLanes([e], today);
		const [first] = barSegments([e], parse('2026-11-30'), lane, 3, today);
		const [second] = barSegments([e], parse('2026-12-07'), lane, 3, today);
		expect(first).toMatchObject({ col: 4, span: 4, contLeft: false, contRight: true });
		expect(second).toMatchObject({ col: 1, span: 3, contLeft: true, contRight: false });
	});
	it('runs an ongoing series up to today and marks it live', () => {
		const e = show(1, '2026-12-17', null);
		const [seg] = barSegments([e], parse('2026-12-14'), packLanes([e], today), 3, today);
		expect(seg).toMatchObject({ col: 4, span: 4, live: true });
	});
});

describe('stackOn', () => {
	it('counts bars above the first lane on a day', () => {
		const a = show(1, '2026-07-28', '2026-08-03');
		const b = show(2, '2026-07-30', '2026-07-31');
		const lane = packLanes([a, b], today);
		expect(stackOn([a, b], lane, parse('2026-07-31'), 3, today)).toBe(1);
		expect(stackOn([a, b], lane, parse('2026-07-29'), 3, today)).toBe(0);
	});
});

describe('helpers', () => {
	it('gives a poster only to seasons finished that day', () => {
		const at = (id: number, status: CalEntry['status'], end: string | null) =>
			({ id, status, end }) as CalEntry;
		const list = [
			at(1, 'finished', '2026-03-10'),
			at(2, 'dropped', '2026-03-10'),
			at(3, 'paused', '2026-03-10'),
			at(4, 'watching', null),
			at(5, 'finished', '2026-03-11')
		];
		expect(seasonsFinishedOn(list, '2026-03-10').map((e) => e.id)).toEqual([1]);
	});
	it('titles an entry popup by its dates', () => {
		expect(entryTitle({ start: '2026-12-20', end: '2026-12-20' })).toBe('December 20, 2026');
		expect(entryTitle({ start: '2026-12-14', end: '2026-12-18' })).toBe('Dec 14 – Dec 18, 2026');
		expect(entryTitle({ start: '2026-12-14', end: null })).toBe('Since Dec 14, 2026');
	});
	it('counts a paused and resumed season once, other seasons separately', () => {
		const bar = (titleId: number, season: number) => ({ titleId, season });
		expect(seasonCount([bar(1, 2), bar(1, 2), bar(1, 3), bar(2, 2)])).toBe(3);
		expect(seasonCount([])).toBe(0);
	});
	it('adds the year to a stretch when asked', () => {
		const label = (start: string, end: string | null, status: CalEntry['status']) =>
			spanLabel({ start, end, status }, true);
		expect(label('2026-06-26', '2026-06-30', 'finished')).toBe('Jun 26 – Jun 30, 2026 · 5 days');
		expect(label('2025-12-30', '2026-01-02', 'paused')).toBe('Dec 30, 2025 – Jan 2, 2026 · paused');
		expect(label('2026-12-14', null, 'watching')).toBe('since Dec 14, 2026 · watching');
	});
	it('counts the days spent on a season', () => {
		const today = '2026-12-21';
		expect(daysSpent({ start: '2023-06-30', end: '2023-07-10' }, today)).toBe('11 days');
		expect(daysSpent({ start: '2023-06-30', end: '2023-06-30' }, today)).toBe('1 day');
		expect(daysSpent({ start: '2026-12-14', end: null }, today)).toBe('8 days');
	});
	it('labels stretches by status', () => {
		expect(spanLabel({ start: '2026-03-01', end: '2026-03-10', status: 'paused' })).toBe(
			'Mar 1 – Mar 10 · paused'
		);
		expect(spanLabel({ start: '2026-03-01', end: '2026-03-10', status: 'finished' })).toBe(
			'Mar 1 – Mar 10 · 10 days'
		);
		expect(spanLabel({ start: '2026-03-01', end: null, status: 'watching' })).toBe(
			'since Mar 1 · watching'
		);
	});
	it('formats half-star ratings', () => {
		expect(stars(7)).toBe('★★★½');
		expect(stars(10)).toBe('★★★★★');
		expect(stars(null)).toBe('');
	});
	it('validates ISO dates', () => {
		expect(isValidDate('2026-02-28')).toBe(true);
		expect(isValidDate('2026-02-30')).toBe(false);
		expect(isValidDate('nope')).toBe(false);
	});
});
