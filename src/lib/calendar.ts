/** Pure date and layout helpers shared by server and client. Dates are 'YYYY-MM-DD' strings. */

export type View = 'week' | 'month' | 'year';
export type Who = string; // a user key, or 'together'

export type Status = 'watching' | 'paused' | 'dropped' | 'finished';
export type Stretch = { id: number; start: string; end: string | null; status: Status };

export type CalEntry = {
	id: number;
	/** null for a title entered by hand */
	tmdbId: number | null;
	titleId: number;
	kind: 'movie' | 'tv';
	title: string;
	yearLabel: string;
	posterPath: string | null;
	runtime: number | null;
	credit: string | null;
	episodes: number | null; // tv: episodes in this season
	seasons: number | null; // tv: number of seasons
	season: number | null;
	start: string;
	end: string | null; // null = still watching (tv only)
	/** films are always 'finished' */
	status: Status;
	/** tv: every stretch of this season by the same people, oldest first (includes this one) */
	stretches: Stretch[];
	/** tv: 1 for the first stretch, 2+ when resumed */
	part: number;
	who: Who;
	ratings: Record<string, number | null>; // user key → half-stars 1..10
	notes: Record<string, string | null>;
	timesLogged: number;
};

export const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];
export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const iso = (d: Date) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parse = (s: string) => {
	const [y, m, d] = s.split('-').map(Number);
	return new Date(y, m - 1, d);
};
export const addDays = (d: Date, n: number) =>
	new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const dayDiff = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 864e5);
export const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
export const isValidDate = (s: string | null): s is string =>
	!!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;

/** First and last day shown for a view anchored at `cursor` (month includes the padding days). */
export function viewRange(view: View, cursor: Date): { from: Date; to: Date } {
	if (view === 'week') {
		const from = startOfWeek(cursor);
		return { from, to: addDays(from, 6) };
	}
	if (view === 'month') {
		const from = startOfWeek(new Date(cursor.getFullYear(), cursor.getMonth(), 1));
		const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
		const weeks = dayDiff(from, last) >= 35 ? 6 : 5;
		return { from, to: addDays(from, weeks * 7 - 1) };
	}
	return { from: new Date(cursor.getFullYear(), 0, 1), to: new Date(cursor.getFullYear(), 11, 31) };
}

/** Moves the cursor one view-length back (-1) or forward (+1). */
export function shiftCursor(view: View, cursor: Date, dir: -1 | 1): Date {
	if (view === 'month') return new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1);
	if (view === 'week') return addDays(cursor, 7 * dir);
	return new Date(cursor.getFullYear() + dir, 0, 1);
}

export const isSeries = (e: CalEntry) => e.kind === 'tv';
/** Ongoing series run up to today for layout purposes. */
export const spanEnd = (e: CalEntry, today: Date) => (e.end ? parse(e.end) : today);
export const overlaps = (e: CalEntry, from: Date, to: Date, today: Date) =>
	parse(e.start) <= to && spanEnd(e, today) >= from;

/**
 * Greedy lane packing for series bars: earlier starts first, longer spans first on ties.
 * Returns the lane index per entry id.
 */
export function packLanes(list: CalEntry[], today: Date): Record<number, number> {
	const ends: Date[] = [];
	const lane: Record<number, number> = {};
	[...list]
		.sort(
			(a, b) =>
				a.start.localeCompare(b.start) || spanEnd(b, today).getTime() - spanEnd(a, today).getTime()
		)
		.forEach((e) => {
			let i = ends.findIndex((end) => end < parse(e.start));
			if (i < 0) {
				i = ends.length;
				ends.push(new Date(0));
			}
			ends[i] = spanEnd(e, today);
			lane[e.id] = i;
		});
	return lane;
}

export type BarSegment = {
	entry: CalEntry;
	col: number; // 1-based grid column
	span: number; // number of days in this row
	lane: number;
	contLeft: boolean; // continues from previous row
	contRight: boolean; // continues into next row
	live: boolean; // still watching and reaches today in this row
};

/** Pieces of series bars that fall inside one 7-day row starting at rowStart. */
export function barSegments(
	series: CalEntry[],
	rowStart: Date,
	lane: Record<number, number>,
	maxLanes: number,
	today: Date
): BarSegment[] {
	const rowEnd = addDays(rowStart, 6);
	return series
		.filter(
			(e) =>
				overlaps(e, rowStart, rowEnd, today) && lane[e.id] !== undefined && lane[e.id] < maxLanes
		)
		.map((e) => {
			const st = parse(e.start);
			const en = spanEnd(e, today);
			const a = st < rowStart ? rowStart : st;
			const b = en > rowEnd ? rowEnd : en;
			return {
				entry: e,
				col: dayDiff(rowStart, a) + 1,
				span: dayDiff(a, b) + 1,
				lane: lane[e.id],
				contLeft: st < rowStart,
				contRight: en > rowEnd,
				live: !e.end && b >= today
			};
		});
}

/** How many extra bars (lane ≥ 1) cover day d; overlays on the poster move below them. */
export function stackOn(
	series: CalEntry[],
	lane: Record<number, number>,
	d: Date,
	max: number,
	today: Date
) {
	return Math.max(
		0,
		...series
			.filter(
				(e) =>
					lane[e.id] !== undefined &&
					lane[e.id] < max &&
					parse(e.start) <= d &&
					spanEnd(e, today) >= d
			)
			.map((e) => lane[e.id])
	);
}

/** Series in lanes ≥ max that cover day d (shown as "+N"). */
export function hiddenOn(
	series: CalEntry[],
	lane: Record<number, number>,
	d: Date,
	max: number,
	today: Date
) {
	return series.filter((e) => lane[e.id] >= max && parse(e.start) <= d && spanEnd(e, today) >= d)
		.length;
}

export const fmtShort = (d: Date) => d.toLocaleDateString('en', { month: 'short', day: 'numeric' });
/** "11 days", first and last day included; a season still running counts up to today */
export function daysSpent(e: Pick<CalEntry, 'start' | 'end'>, today: string) {
	const n = dayDiff(parse(e.start), parse(e.end ?? today)) + 1;
	return `${n} day${n === 1 ? '' : 's'}`;
}
/** "Jun 26 – Jun 30, 2026"; both years when the span crosses New Year */
function rangeWithYear(st: Date, en: Date) {
	const startYear = st.getFullYear() === en.getFullYear() ? '' : `, ${st.getFullYear()}`;
	return `${fmtShort(st)}${startYear} – ${fmtShort(en)}, ${en.getFullYear()}`;
}
export function spanLabel(e: Pick<CalEntry, 'start' | 'end' | 'status'>, withYear = false) {
	const st = parse(e.start);
	if (!e.end) return `since ${fmtShort(st)}${withYear ? `, ${st.getFullYear()}` : ''} · watching`;
	const en = parse(e.end);
	const range = withYear ? rangeWithYear(st, en) : `${fmtShort(st)} – ${fmtShort(en)}`;
	if (e.status === 'paused') return `${range} · paused`;
	if (e.status === 'dropped') return `${range} · dropped`;
	return `${range} · ${daysSpent(e, e.end)}`;
}

/** A day in full: "December 20, 2026" */
export const dayTitle = (ds: string) =>
	parse(ds).toLocaleDateString('en', {
		month: 'long',
		day: 'numeric',
		year: 'numeric'
	});

/** Popup title for an entry: its day, or for a season "Dec 14 – Dec 18, 2026" / "Since Dec 14, 2026" */
export function entryTitle(e: Pick<CalEntry, 'start' | 'end'>) {
	const st = parse(e.start);
	if (!e.end) return `Since ${fmtShort(st)}, ${st.getFullYear()}`;
	if (e.end === e.start) return dayTitle(e.start);
	return rangeWithYear(st, parse(e.end));
}

/** Different seasons among these bars: one paused and resumed has several bars but counts once. */
export const seasonCount = (series: Pick<CalEntry, 'titleId' | 'season'>[]) =>
	new Set(series.map((e) => `${e.titleId}:${e.season}`)).size;

/** Seasons finished on a day: they get a poster there, like a film. */
export const seasonsFinishedOn = (series: CalEntry[], ds: string) =>
	series.filter((e) => e.end === ds && e.status === 'finished');

export const STATUS_LABEL: Record<Status, string> = {
	watching: 'Watching',
	paused: 'Paused',
	dropped: 'Dropped',
	finished: 'Finished'
};

/** "★★★½" from half-stars 1..10 */
export function stars(half: number | null | undefined) {
	if (!half) return '';
	return '★'.repeat(Math.floor(half / 2)) + (half % 2 ? '½' : '');
}

export function viewTitle(view: View, cursor: Date) {
	if (view === 'month') return `${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`;
	if (view === 'year') return `${cursor.getFullYear()}`;
	const s = startOfWeek(cursor);
	const e = addDays(s, 6);
	const m = (d: Date) => MONTHS[d.getMonth()].slice(0, 3);
	return s.getMonth() === e.getMonth()
		? `${m(s)} ${s.getDate()} – ${e.getDate()}, ${e.getFullYear()}`
		: `${m(s)} ${s.getDate()} – ${m(e)} ${e.getDate()}, ${e.getFullYear()}`;
}
