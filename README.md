# MovieCal

A private film & series diary for two people, on a calendar (week / month / year).
SvelteKit 3 + Drizzle + Postgres, Google sign-in, film data from TMDB. `mockup.html` is the approved UI reference.

## Deploy on Railway

1. **Create the project**: New Project → Deploy from GitHub repo → this repo. Add a **Postgres** database to the same project.
2. **Variables** on the app service (all are also needed at build time; Railway provides them):

   | Variable                                    | Value                                                                  |
   | ------------------------------------------- | ---------------------------------------------------------------------- |
   | `DATABASE_URL`                              | `${{Postgres.DATABASE_URL}}` (reference to the Postgres service)       |
   | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | from step 4                                                            |
   | `ALLOWED_USERS`                             | `Hank <hank@…>, Lala <lala@…>`: exactly two; the order sets the colors |
   | `TMDB_READ_TOKEN`                           | from step 5                                                            |
   | `ORIGIN`                                    | `https://${{RAILWAY_PUBLIC_DOMAIN}}` (fills in the generated domain)   |

3. **Domain**: Settings → Networking → Generate Domain (works before the first deploy). `ORIGIN` picks it up through the reference above.
4. **Google sign-in**: [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services
   - OAuth consent screen: External, app name "MovieCal". While in _Testing_ mode, add both email addresses as test users.
   - Credentials → Create OAuth client ID → Web application. Authorized redirect URI: `https://<your domain>/login/google/callback`
5. **TMDB**: create an account at [themoviedb.org](https://www.themoviedb.org/), then Settings → API → request a key and copy the **API Read Access Token** (the long one).

`railway.json` builds with `npm run build`, runs `npm run migrate` before each deploy (applies `drizzle/` migrations), and starts with `npm start`.

## Development

```sh
npm install
cp .env.example .env   # fill in values
npm run dev
```

- `npm run check`: type-check · `npm run lint` · `npm test`: unit tests (calendar layout logic)
- Schema change: edit `src/lib/server/db/schema.ts`, then `npm run db:generate` and commit the new file in `drizzle/`.
- Colors live in `src/lib/styles/theme.css`; swap the whole palette there.
