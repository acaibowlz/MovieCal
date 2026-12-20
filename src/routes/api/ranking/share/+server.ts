import { json } from '@sveltejs/kit';
import { disableShare, enableShare } from '#lib/server/rankings.ts';
import type { RequestHandler } from './$types';

/** Turns on the public link to your own top 10 (or returns the existing one): { token }. */
export const POST: RequestHandler = async ({ locals }) => {
	return json({ token: await enableShare(locals.user!.id) });
};

/** Turns the link off; the old link stops working. Sharing again makes a new one. */
export const DELETE: RequestHandler = async ({ locals }) => {
	await disableShare(locals.user!.id);
	return json({ ok: true });
};
