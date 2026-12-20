import { defineEnvVars } from '@sveltejs/kit/env';

export type AllowedUser = { key: string; name: string; email: string };

/** "Hank <hank@example.com>, Lala <lala@example.com>" → [{ key: 'hank', name: 'Hank', email }, …] */
function parseAllowedUsers(value: string | undefined): AllowedUser[] {
	if (!value) throw new Error('ALLOWED_USERS is not set, e.g. "Hank <a@x.com>, Lala <b@y.com>"');
	const users = value
		.split(',')
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) => {
			const match = part.match(/^(.+?)\s*<\s*([^>\s]+@[^>\s]+)\s*>$/);
			if (!match) throw new Error(`ALLOWED_USERS: can't read "${part}", expected "Name <email>"`);
			const name = match[1].trim();
			return {
				key: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
				name,
				email: match[2].toLowerCase()
			};
		});
	if (users.length !== 2)
		throw new Error(`ALLOWED_USERS must list exactly two people, got ${users.length}`);
	return users;
}

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'Postgres connection string (Railway sets this on the Postgres service).'
	},
	GOOGLE_CLIENT_ID: { description: 'OAuth client ID from Google Cloud Console.' },
	GOOGLE_CLIENT_SECRET: { description: 'OAuth client secret from Google Cloud Console.' },
	ALLOWED_USERS: {
		description:
			'The two people allowed to sign in: "Hank <a@x.com>, Lala <b@y.com>". Order sets the person colors.',
		schema: parseAllowedUsers
	},
	TMDB_READ_TOKEN: { description: 'TMDB "API Read Access Token" (v4 bearer token).' }
});
