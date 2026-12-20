import { redirect } from '@sveltejs/kit';
import { decodeIdToken } from 'arctic';
import { createSession, google, userForEmail } from '#lib/server/auth.ts';
import type { RequestHandler } from './$types';

type GoogleClaims = { email?: string; email_verified?: boolean };

export const GET: RequestHandler = async ({ cookies, url }) => {
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');
	const savedState = cookies.get('google_state');
	const verifier = cookies.get('google_verifier');
	cookies.delete('google_state', { path: '/' });
	cookies.delete('google_verifier', { path: '/' });

	if (!code || !state || !verifier || state !== savedState) redirect(303, '/login?error=expired');

	let claims: GoogleClaims;
	try {
		const tokens = await google(url.origin).validateAuthorizationCode(code, verifier);
		claims = decodeIdToken(tokens.idToken()) as GoogleClaims;
	} catch {
		redirect(303, '/login?error=google');
	}

	const user = claims.email && claims.email_verified ? await userForEmail(claims.email) : null;
	if (!user) redirect(303, '/login?error=not-allowed');

	await createSession(cookies, user.id);
	redirect(303, '/');
};
