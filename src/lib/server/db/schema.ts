import {
	pgTable,
	pgEnum,
	serial,
	integer,
	smallint,
	text,
	date,
	timestamp,
	jsonb,
	primaryKey,
	unique,
	index,
	check
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

/** Everyone who has signed in: the two owners and guests. Rows come from OWNER_USERS / GUEST_USERS. */
export const users = pgTable('users', {
	id: serial('id').primaryKey(),
	/** short lowercase key used in URLs and CSS tokens, e.g. "hank" → var(--who-hank) */
	key: text('key').notNull().unique(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	/** secret part of the public link to this person's top 10; NULL = not shared */
	shareToken: text('share_token').unique(),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const sessions = pgTable('sessions', {
	/** sha-256 of the session token held in the cookie */
	id: text('id').primaryKey(),
	userId: integer('user_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' }),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
});

export const titleKind = pgEnum('title_kind', ['movie', 'tv']);
/**
 * A stretch of watching. Films are always 'finished'. A series season can be watched in several
 * stretches: 'paused' (may resume later) and 'dropped' (gave up) end on the day you stopped.
 */
export const entryStatus = pgEnum('entry_status', ['watching', 'paused', 'dropped', 'finished']);

/** Local copy of the TMDB data we display, filled the first time a title is logged. */
export const titles = pgTable(
	'titles',
	{
		id: serial('id').primaryKey(),
		/** always set for titles saved now; nullable because titles could once be entered by hand */
		tmdbId: integer('tmdb_id'),
		kind: titleKind('kind').notNull(),
		title: text('title').notNull(),
		/** "2023", "2022–", "2018–2023" */
		yearLabel: text('year_label').notNull(),
		firstYear: integer('first_year'),
		posterPath: text('poster_path'),
		/** movie: runtime; tv: average episode length over the whole show (minutes) */
		runtime: integer('runtime'),
		/** movie: director; tv: network */
		credit: text('credit'),
		/** tv only: episode count per season, index 0 = season 1 */
		seasonEpisodes: jsonb('season_episodes').$type<number[]>(),
		/** tv only: average episode length per season (minutes), same order; null = not known */
		seasonRuntimes: jsonb('season_runtimes').$type<(number | null)[]>(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [unique('titles_tmdb_kind').on(t.tmdbId, t.kind)]
);

/**
 * One viewing. A film is a single day (finished_on = started_on).
 * A series entry is one season: started_on → finished_on, or finished_on NULL while still watching.
 * Who watched lives in entry_viewers: one row = solo, two rows = together.
 */
export const entries = pgTable(
	'entries',
	{
		id: serial('id').primaryKey(),
		titleId: integer('title_id')
			.notNull()
			.references(() => titles.id),
		season: smallint('season'),
		startedOn: date('started_on').notNull(),
		/** the day the stretch ended (finished, paused or dropped); NULL while watching */
		finishedOn: date('finished_on'),
		status: entryStatus('status').notNull().default('finished'),
		createdBy: integer('created_by')
			.notNull()
			.references(() => users.id),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		index('entries_range').on(t.startedOn, t.finishedOn),
		check('entries_dates', sql`${t.finishedOn} IS NULL OR ${t.finishedOn} >= ${t.startedOn}`),
		check('entries_open_iff_watching', sql`(${t.status} = 'watching') = (${t.finishedOn} IS NULL)`)
	]
);

export const entryViewers = pgTable(
	'entry_viewers',
	{
		entryId: integer('entry_id')
			.notNull()
			.references(() => entries.id, { onDelete: 'cascade' }),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id),
		/** half-stars: 1 = ½★ … 10 = ★★★★★; NULL = not rated */
		rating: smallint('rating'),
		note: text('note'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		primaryKey({ columns: [t.entryId, t.userId] }),
		check('entry_viewers_rating', sql`${t.rating} IS NULL OR ${t.rating} BETWEEN 1 AND 10`)
	]
);

/** Each person's all-time top 10 films. Position 1 is the favourite. */
export const rankings = pgTable(
	'rankings',
	{
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		position: smallint('position').notNull(),
		titleId: integer('title_id')
			.notNull()
			.references(() => titles.id),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		primaryKey({ columns: [t.userId, t.position] }),
		unique('rankings_user_title').on(t.userId, t.titleId),
		check('rankings_position', sql`${t.position} BETWEEN 1 AND 10`)
	]
);

/**
 * Titles to watch. The two owners share one list; each guest has their own. A row stays after the title is logged but is no longer
 * shown (see server/watchlist.ts).
 */
export const watchlist = pgTable(
	'watchlist',
	{
		/** 'owners', or 'guest:<key>' (see server/access.ts) */
		list: text('list').notNull().default('owners'),
		titleId: integer('title_id')
			.notNull()
			.references(() => titles.id),
		/** tv only: the season they want to watch; NULL = any */
		season: smallint('season'),
		addedBy: integer('added_by')
			.notNull()
			.references(() => users.id),
		addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.list, t.titleId] })]
);

export const rankingsRelations = relations(rankings, ({ one }) => ({
	title: one(titles, { fields: [rankings.titleId], references: [titles.id] }),
	user: one(users, { fields: [rankings.userId], references: [users.id] })
}));

export const entriesRelations = relations(entries, ({ one, many }) => ({
	title: one(titles, { fields: [entries.titleId], references: [titles.id] }),
	viewers: many(entryViewers)
}));

export const entryViewersRelations = relations(entryViewers, ({ one }) => ({
	entry: one(entries, { fields: [entryViewers.entryId], references: [entries.id] }),
	user: one(users, { fields: [entryViewers.userId], references: [users.id] })
}));

export const titlesRelations = relations(titles, ({ many }) => ({
	entries: many(entries)
}));

export type User = typeof users.$inferSelect;
export type Title = typeof titles.$inferSelect;
export type Entry = typeof entries.$inferSelect;
