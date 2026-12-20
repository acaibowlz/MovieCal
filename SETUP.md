# Setting up MovieCal

MovieCal is a single SvelteKit app with a Postgres database. It's set up to deploy on
[Railway](https://railway.com), but it runs anywhere Node and Postgres do.

## 1. Create the project

New Project → Deploy from GitHub repo → this repo. Add a **Postgres** database to the
same project, then Settings → Networking → **Generate Domain** on the app service.

## 2. Set the variables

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

## 3. Deploy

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
