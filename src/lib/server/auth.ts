import { Google } from 'arctic';
import { eq } from 'drizzle-orm';
import type { Cookies } from '@sveltejs/kit';
import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } from '$app/env/private';
import { allowedByEmail, isAllowed } from './access';
import { db } from './db';
import { sessions, users, type User } from './db/schema';

export const SESSION_COOKIE = 'session';
const DAY = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 60;

export const google = (origin: string) =>
	new Google(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, `${origin}/login/google/callback`);

function randomToken(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(24));
	return Buffer.from(bytes).toString('base64url');
}

async function hash(token: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
	return Buffer.from(digest).toString('hex');
}

/** The allowed person for this Google email, or null. Creates/updates their users row. */
export async function userForEmail(email: string): Promise<User | null> {
	const allowed = allowedByEmail(email);
	if (!allowed) return null;
	return upsertUser(allowed);
}

/**
 * A person is identified by their name in OWNER_USERS / GUEST_USERS (the key), so changing someone's
 * email there just moves their account and entries to the new address.
 */
export async function upsertUser(u: { key: string; name: string; email: string }): Promise<User> {
	const [row] = await db
		.insert(users)
		.values(u)
		.onConflictDoUpdate({ target: users.key, set: { name: u.name, email: u.email } })
		.returning();
	return row;
}

export async function createSession(cookies: Cookies, userId: number) {
	const token = randomToken();
	const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
	await db.insert(sessions).values({ id: await hash(token), userId, expiresAt });
	setCookie(cookies, token, expiresAt);
}

/** Looks up the session behind the cookie; extends it when it is past half its life. */
export async function validateSession(cookies: Cookies): Promise<User | null> {
	const token = cookies.get(SESSION_COOKIE);
	if (!token) return null;
	const id = await hash(token);
	const [row] = await db
		.select({ user: users, expiresAt: sessions.expiresAt })
		.from(sessions)
		.innerJoin(users, eq(sessions.userId, users.id))
		.where(eq(sessions.id, id));
	// taken off the list (or given another email): signed out right away
	if (!row || row.expiresAt.getTime() < Date.now() || !isAllowed(row.user)) {
		if (row) await db.delete(sessions).where(eq(sessions.id, id));
		cookies.delete(SESSION_COOKIE, { path: '/' });
		return null;
	}
	if (row.expiresAt.getTime() - Date.now() < (SESSION_DAYS / 2) * DAY) {
		const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
		await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, id));
		setCookie(cookies, token, expiresAt);
	}
	return row.user;
}

export async function endSession(cookies: Cookies) {
	const token = cookies.get(SESSION_COOKIE);
	if (token) await db.delete(sessions).where(eq(sessions.id, await hash(token)));
	cookies.delete(SESSION_COOKIE, { path: '/' });
}

function setCookie(cookies: Cookies, token: string, expires: Date) {
	cookies.set(SESSION_COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', expires });
}
