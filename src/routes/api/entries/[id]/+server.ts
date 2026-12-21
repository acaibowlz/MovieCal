import { json } from '@sveltejs/kit';
import { InputError, deleteEntry, saveEntry, type SaveInput } from '#lib/server/entries.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = async ({ request, params, locals }) => {
	try {
		const body = (await request.json()) as SaveInput;
		const id = await saveEntry({ ...body, id: Number(params.id) }, locals.user!);
		return json({ id });
	} catch (e) {
		if (e instanceof InputError) return json({ error: e.message }, { status: 400 });
		throw e;
	}
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || !(await deleteEntry(id, locals.user!)))
		return json({ error: 'Entry not found' }, { status: 404 });
	return new Response(null, { status: 204 });
};
