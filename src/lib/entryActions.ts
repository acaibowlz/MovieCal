import type { CalEntry } from '#lib/calendar.ts';

/** Sends JSON to the entries API; returns an error message, or null when it worked. */
export async function sendEntry(
	url: string,
	method: string,
	body?: object
): Promise<string | null> {
	const res = await fetch(url, {
		method,
		headers: body ? { 'content-type': 'application/json' } : undefined,
		body: body ? JSON.stringify(body) : undefined
	});
	if (res.ok) return null;
	const err = (await res.json().catch(() => null)) as { error?: string } | null;
	return err?.error ?? (method === 'DELETE' ? 'Could not delete' : 'Could not save');
}

/** Pause: end this stretch today (or on its start day, if that's later). */
export const pauseEntry = (e: CalEntry, today: string) =>
	sendEntry(`/api/entries/${e.id}`, 'PUT', {
		tmdbId: e.tmdbId,
		titleId: e.titleId,
		kind: e.kind,
		season: e.season,
		start: e.start,
		end: today < e.start ? e.start : today,
		status: 'paused',
		who: e.who,
		notes: e.notes
	});

/** Resume: start a new stretch of the same season today. */
export const resumeEntry = (e: CalEntry, today: string) =>
	sendEntry('/api/entries', 'POST', {
		tmdbId: e.tmdbId,
		titleId: e.titleId,
		kind: e.kind,
		season: e.season,
		start: today,
		status: 'watching',
		who: e.who
	});

export const deleteEntry = (e: CalEntry) => sendEntry(`/api/entries/${e.id}`, 'DELETE');
