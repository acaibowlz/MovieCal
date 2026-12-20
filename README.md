# MovieCal

**A shared film & series diary for two, laid out on a calendar.**

Letterboxd is built for everyone. MovieCal is built for a couple. Log what you watched,
alone or together, and see your viewing history the way you lived it: day by day, week
by week, across the whole year.

---

## Highlights

### Your watching, on a calendar

- **Week view**: large posters for each day, with ratings and series progress underneath.
- **Month view**: one glance at the month, one poster per day.
- **Year view**: every film of the year in date order, with a small activity grid beside it.
- Switch between each person and **Together**. A person's view includes what you watched together.
- Running totals for the period you're looking at: films, series, hours watched and average rating.

### Logging takes seconds

- Start typing a title and pick it from the dropdown, e.g. _Past Lives (2023)_.
  Posters, year, director or network, and runtime are filled in automatically.
- New entries default to **Together**. Switch to just one of you in a tap.
- On desktop, hover any past day and click **+** to log straight onto that date.
- Half-star ratings and a private note for each person, even on shared entries.

### Series, the way you actually watch them

Seasons appear as bars spanning the days you watched them, alongside your film posters.

- Every bar ends with its status: **Watching**, **Paused**, **Dropped** or **Finished**.
- **Pause today** / **Resume today**: life gets in the way. A season can be watched in
  several stretches, and its history is kept.
- Rate a season when you finish it, or when you drop it so you remember why.

### Top 10

- Each of you keeps a ranked list of your all-time favourite films. Drag to reorder.
- Every pick shows when you last watched it, and how many times.
- **Share** your list with a private link. Anyone with the link can see it without
  signing in. Turn the link off at any time, and the old link stops working.

### Private by design

- Sign in with Google. Only the two email addresses you choose can get in.
- No public profiles, no feed, no followers. The only thing ever public is a Top 10
  link you choose to share.
- Works well on a phone, with a layout made for it.

---

## Run your own

MovieCal is a single SvelteKit app with a Postgres database. It's set up to deploy on
[Railway](https://railway.com), but it runs anywhere Node and Postgres do.

### 1. Create the project

New Project → Deploy from GitHub repo → this repo. Add a **Postgres** database to the
same project, then Settings → Networking → **Generate Domain** on the app service.

### 2. Set the variables

| Variable                                    | Value                                                                  |
| ------------------------------------------- | ---------------------------------------------------------------------- |
| `DATABASE_URL`                              | `${{Postgres.DATABASE_URL}}`                                           |
| `ALLOWED_USERS`                             | `Ann <ann@…>, Ben <ben@…>`: exactly two people; the order sets colours |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | from Google, see below                                                 |
| `TMDB_READ_TOKEN`                           | from TMDB, see below                                                   |
| `ORIGIN`                                    | `https://${{RAILWAY_PUBLIC_DOMAIN}}`                                   |

- **Google sign-in**: in the [Google Cloud Console](https://console.cloud.google.com/),
  go to APIs & Services.
  - Set up the OAuth consent screen as External. While it's in _Testing_ mode, add both
    email addresses as test users.
  - Create an OAuth client ID (Web application) with the redirect URI
    `https://<your domain>/login/google/callback`.
- **TMDB**: create a free account at [themoviedb.org](https://www.themoviedb.org/), then go
  to Settings → API and copy the **API Read Access Token**.

### 3. Deploy

Each deploy builds the app, applies any pending database migrations, then starts the
server. The steps are configured in `railway.json`.

---

## Development

```sh
npm install
cp .env.example .env   # fill in values
npm run dev
```

| Command               | What it does                                                   |
| --------------------- | -------------------------------------------------------------- |
| `npm run check`       | Type-check                                                     |
| `npm run lint`        | Prettier + ESLint                                              |
| `npm test`            | Unit tests (calendar layout logic)                             |
| `npm run db:generate` | Create a migration after editing `src/lib/server/db/schema.ts` |

- **Stack**: SvelteKit + TypeScript, Drizzle ORM, Postgres, Google OAuth (Arctic), TMDB.
- **Theme**: all colours live in `src/lib/styles/theme.css`, so the whole palette can be swapped in one place.
- **Design reference**: `mockup.html` is the original approved UI.

---

<sub>This product uses the TMDB API but is not endorsed or certified by TMDB.</sub>
