import { defineEnvVars } from '@sveltejs/kit/env';
import { parseUsers } from './lib/allowedUsers.ts';

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'Postgres connection string (Railway sets this on the Postgres service).'
	},
	GOOGLE_CLIENT_ID: { description: 'OAuth client ID from Google Cloud Console.' },
	GOOGLE_CLIENT_SECRET: { description: 'OAuth client secret from Google Cloud Console.' },
	OWNER_USERS: {
		description:
			'The two people who share the diary: "Hank <a@x.com>, Lala <b@y.com>". Order sets the person colors.',
		schema: (value: string | undefined) => {
			const users = parseUsers('OWNER_USERS', value);
			if (users.length !== 2)
				throw new Error(
					`OWNER_USERS must list exactly two people, e.g. "Hank <a@x.com>, Lala <b@y.com>", got ${users.length}`
				);
			return users;
		}
	},
	GUEST_USERS: {
		description:
			'Optional: people who may sign in but only see their own diary, in the same format.',
		schema: (value: string | undefined) => parseUsers('GUEST_USERS', value)
	},
	TMDB_READ_TOKEN: { description: 'TMDB "API Read Access Token" (v4 bearer token).' }
});
