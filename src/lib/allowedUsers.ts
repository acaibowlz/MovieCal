export type AllowedUser = { key: string; name: string; email: string };

/** "Hank <hank@example.com>, Lala <lala@example.com>" → [{ key: 'hank', name: 'Hank', email }, …] */
export function parseUsers(variable: string, value: string | undefined): AllowedUser[] {
	return (value ?? '')
		.split(',')
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) => {
			const match = part.match(/^(.+?)\s*<\s*([^>\s]+@[^>\s]+)\s*>$/);
			if (!match) throw new Error(`${variable}: can't read "${part}", expected "Name <email>"`);
			const name = match[1].trim();
			return {
				key: name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-'),
				name,
				email: match[2].toLowerCase()
			};
		});
}

/**
 * The name identifies the account, so two people with the same one would share a diary.
 * Refuse to start instead.
 */
export function checkDistinct(users: AllowedUser[]) {
	const keys = new Set(['together']); // used for joint entries
	const emails = new Set<string>();
	for (const u of users) {
		if (keys.has(u.key) || !/[\p{L}\p{N}]/u.test(u.key))
			throw new Error(`OWNER_USERS / GUEST_USERS: the name "${u.name}" is taken or not usable`);
		if (emails.has(u.email))
			throw new Error(`OWNER_USERS / GUEST_USERS: ${u.name}'s email is listed twice`);
		keys.add(u.key);
		emails.add(u.email);
	}
}
