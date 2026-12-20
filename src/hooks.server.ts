import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { validateSession } from '#lib/server/auth.ts';

const PUBLIC_PATHS = ['/login', '/login/google', '/login/google/callback'];

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = await validateSession(event.cookies);

	// /top/<token>: a shared top 10, readable by anyone with the link
	const isPublic =
		PUBLIC_PATHS.includes(event.url.pathname) || event.url.pathname.startsWith('/top/');
	if (!event.locals.user && !isPublic) {
		if (event.url.pathname.startsWith('/api/')) {
			return new Response('Not signed in', { status: 401 });
		}
		redirect(303, '/login');
	}
	return resolve(event);
};
