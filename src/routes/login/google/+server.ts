import { redirect } from '@sveltejs/kit';
import { generateCodeVerifier, generateState } from 'arctic';
import { google } from '#lib/server/auth.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ cookies, url }) => {
	const state = generateState();
	const codeVerifier = generateCodeVerifier();
	const authUrl = google(url.origin).createAuthorizationURL(state, codeVerifier, [
		'openid',
		'email',
		'profile'
	]);
	authUrl.searchParams.set('prompt', 'select_account');

	const opts = { path: '/', httpOnly: true, sameSite: 'lax', maxAge: 600 } as const;
	cookies.set('google_state', state, opts);
	cookies.set('google_verifier', codeVerifier, opts);
	redirect(302, authUrl, { external: ['https://accounts.google.com'] });
};
