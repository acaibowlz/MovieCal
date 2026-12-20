import { json } from '@sveltejs/kit';
import { InputError, saveEntry, type SaveInput } from '#lib/server/entries.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
	try {
		const id = await saveEntry((await request.json()) as SaveInput, locals.user!);
		return json({ id }, { status: 201 });
	} catch (e) {
		if (e instanceof InputError) return json({ error: e.message }, { status: 400 });
		throw e;
	}
};
