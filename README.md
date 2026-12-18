# Radio FDLR

Private web player for Radio IES Fernando de los Ríos. Listeners log in with their school email (a 6-digit code is emailed to them, through [Better Auth](https://www.better-auth.com/)'s email OTP plugin) and then hear the AzuraCast station through this app.

Everything runs on [Bun](https://bun.com/) (1.4 or newer): installs, builds, the dev server and production. `server.js` is the only thing exposed at fdlr.srizan.dev. It serves the SvelteKit app (`/`, `/entrar`, `/stream`, `/nowplaying`, `/art/*`) and passes every other path to AzuraCast, but only for people logged in to the radio or to AzuraCast itself. AzuraCast admins log in at `/login` as before.

## Login

Better Auth is set up in `src/lib/server/create-auth.ts`, which both SvelteKit and `server.js` use. Users, sessions and pending codes live in a SQLite file (`DATABASE_PATH`, by default `data/radio.sqlite`; in Docker, the `data` volume). Its tables are created or updated when the app starts. Better Auth's own endpoints answer under `/entrar/auth/`, ready for the browser client if, for example, passkeys are added.

## Configuration

Copy `.env.example` to `.env` and fill it in. `ALLOWED_EMAIL_DOMAINS` and `ALLOWED_EMAILS` decide who can log in; removing an entry also ends that person's sessions. Codes are emailed through Resend: set `RESEND_API_KEY`, and `MAIL_FROM` on a domain verified in Resend. Without the key, codes only appear in the server log.

## Development

```sh
bun install
SESSION_SECRET=$(openssl rand -hex 32) ALLOWED_EMAIL_DOMAINS=g.educaand.es ALLOWED_EMAILS= \
  AZURACAST_URL=http://radio bun run dev
```

`bun run dev` only serves the SvelteKit app. To try the whole front door (with the AzuraCast proxy), run `bun run preview`, which builds and then starts `server.js` on port 3000.

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`: it builds the image, publishes it to `ghcr.io/iesfdlr/radio` (tagged `latest` and the commit SHA), joins the tailnet as an ephemeral `tag:ci` node using the `TS_AUTHKEY` secret (a reusable, ephemeral auth key tagged `tag:ci`), and runs `deploy.sh ci` on the radio host over Tailscale SSH. The host only pulls images; it never builds.

On the radio host:

```sh
doas sh deploy.sh        # redeploy the last image, for example after editing .env
doas sh deploy.sh undo   # point the tunnel back at AzuraCast
```

A deploy starts the new version next to the old one on the same port. The old one stops taking new connections and keeps playing to its listeners for up to `DRAIN_SECONDS` (default 600), and their players then reconnect by themselves with a gap of about a second. Both versions share the SQLite database, so sessions and a code sent before a deploy still work after it.
