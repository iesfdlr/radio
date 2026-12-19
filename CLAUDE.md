# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A private web player for Radio IES Fernando de los Ríos. Listeners log in with an allowed email (a 6-digit code via Better Auth's email OTP plugin, sent with Resend; or, once they've set one up at `/cuenta`, a password or a passkey), then hear an AzuraCast/Icecast station through this app. Everything runs on Bun (>= 1.4): installs, dev, build and production. User-facing text is in Spanish.

## Commands

```sh
bun install
bun run dev        # SvelteKit app only (no AzuraCast proxy)
bun run preview    # build, then run server.js on :3000 (the full front door, incl. AzuraCast proxy)
bun run check      # svelte-kit sync + svelte-check (the only static check; there is no test suite or linter)
bun run email      # react-email preview server for src/lib/server/emails on :3001
```

`bun run dev` needs env vars, e.g.:

```sh
SESSION_SECRET=$(openssl rand -hex 32) ALLOWED_EMAIL_DOMAINS=g.educaand.es ALLOWED_EMAILS= \
  AZURACAST_URL=http://radio bun run dev
```

Without `RESEND_API_KEY`, login codes are printed to the server log (`[login] código para ...`).

## Architecture

There are two layers, and changes often have to touch both:

1. **`server.js`** — the Bun front door (the only thing exposed at fdlr.srizan.dev). It imports the built SvelteKit server from `build/server/server.js`, serves `build/client` static files directly, and sends app routes to SvelteKit. Every other path is reverse-proxied (HTTP and websockets) to AzuraCast, but only for users with a valid radio session or a valid AzuraCast cookie/API key (checked against `/api/frontend/account/me`, cached for 60 s). AzuraCast's login pages are always allowed through.
   - **Adding a SvelteKit route means updating the `APP_ROUTES` regex in `server.js`**, or else it will be proxied to AzuraCast. Public (logged-out) routes must also be added to `PUBLIC_PATHS` in `src/hooks.server.ts`.
   - On SIGTERM it drains existing connections (listeners keep playing) for up to `DRAIN_SECONDS`. It uses `reusePort` so the old and new versions can share port 3000 during a deploy.

2. **SvelteKit app** (`src/`, adapter-bun, Svelte 5 with runes forced on for project files):
   - `src/hooks.server.ts` runs Better Auth migrations on startup (`init`), sets `locals.email` from the session, redirects unauthenticated HTML requests to `/entrar`, and mounts Better Auth's endpoints under `/entrar/auth/`.
   - `/entrar` — login page, email first: `continue` checks the allow list and the Cap captcha, then offers only the methods that account has (passkey, password; an email code always works, and is sent straight away to accounts with nothing else). Passing the captcha gives a signed 15-minute ticket for that email (`src/lib/server/ticket.ts`) that the `send` and `password` actions require, so the captcha is solved once. Passkey sign-in needs WebAuthn in the page, so it uses the browser client in `src/lib/auth-client.ts` (import it dynamically from event handlers; it touches `location`). Form input is validated with zod schemas in `src/lib/server/forms.ts`.
   - `/cuenta` — set or replace the password (no current password needed: a session could get a code anyway) and add/remove passkeys. Accounts are still only created by the first code login (`disableSignUp`).
   - `src/routes/(app)/` holds every logged-in page. Its layout renders the shared header (`src/lib/components/site-header.svelte`: brand, section links, the profile button and its card), floating over the page, so pages start with `pt-18`. New sections go in the header's `links` list; a page can add its own header items with `headerItems(snippet)` from `#lib/header.svelte.ts`. The header's menu is portaled outside the page's dark wrapper, so it sets `scheme-dark` itself.
   - `/cap/[siteKey]/[action]` — proxies the captcha widget's calls (challenge, redeem, …) to Cap, which only listens on localhost; `siteverify` and the dashboard stay private. The widget (`src/lib/components/captcha.svelte`) is bundled from `cap-widget`, and its solver WASM files come from `@cap.js/wasm` through Vite, so nothing loads from a CDN.
   - The player's state and `<audio>` element live in the `(app)` layout (`#lib/player.svelte.ts`, `usePlayer()`), so playback survives client-side navigation. If you leave `/` with music on, `src/lib/components/mini-player.svelte` pops out in a corner, and pages leave room for it with `var(--player-gap)`. A full page load (a non-enhanced form, AzuraCast's pages) still stops the audio.
   - `/` — the player. `/nowplaying` returns JSON from AzuraCast's nowplaying API, and `/nowplaying/live` pushes the same JSON as Server-Sent Events. Behind it, `src/lib/server/nowplaying.ts` keeps one connection to AzuraCast's live feed (Centrifugo SSE, the "high-performance now playing updates" setting) for all browsers, and polls instead if the feed is down. Centrifugo refuses channels with non-ASCII characters, so this needs an ASCII station short name (`STATION`); `/stream` relays the Icecast mount so audio is only reachable with a session; `/art/[id]` proxies cover art.
   - `/enlaces` — private stream links, like API keys: `/stream/<token>.mp3` plays the station in other software (VLC, radio apps) without a session. Only the token's SHA-256 is stored, so the URL is shown once. Both `/stream` routes go through `relayStream` in `src/lib/server/listeners.ts`, which passes ICY metadata through, sends Icecast the listener's User-Agent and IP (X-Forwarded-For) for AzuraCast's listener stats, and records every connection in the `listen` table (email, link or null for the web player, start/end, a 60 s `seen_at` heartbeat, IP, user agent); `[escucha]` lines in the log say who starts and stops. A deleted link, or an owner taken off the allow list, stops playing at the next heartbeat. These tables (`stream_link`, `listen`) are created by that module, not by Better Auth's migrations.

### Shared auth code

`src/lib/server/create-auth.ts` and `src/lib/server/allow.ts` are imported by **both** SvelteKit (via `src/lib/server/auth.ts`) and `server.js` (raw `.ts`, run by Bun directly, outside the Vite build). Consequently:
- They must not import SvelteKit modules (`$app/*`) or other project files beyond each other. The Dockerfile copies only these two files next to `server.js`; adding an import means updating the Dockerfile.
- React/react-email is loaded via a dynamic `import()` only when sending mail, so `server.js` (which never sends mail) doesn't load it.
- Both processes open the same SQLite file (`DATABASE_PATH`, default `data/radio.sqlite`) with WAL mode, so two app versions can share it during deploys.
- The allow list is checked on every session read: removing an email/domain from `ALLOWED_EMAILS`/`ALLOWED_EMAIL_DOMAINS` ends those sessions.

### Configuration

Env vars for SvelteKit are declared and validated in `src/env.ts` (`defineEnvVars`) and read from `$app/env/private`. `server.js` reads `process.env` directly, so a new variable it needs must be handled there too. See `.env.example` for the deploy-time `.env`.

### Conventions

- Import project code through the `#lib` / `#lib/*` alias (Node subpath imports in `package.json`), not `$lib`, and with explicit `.ts` extensions.
- `src/lib/components/ui/` is generated by shadcn-svelte (`components.json`); add components with the shadcn-svelte CLI rather than hand-writing them. Styling is Tailwind v4 (`src/routes/layout.css`).
- Commits follow Conventional Commits (`feat(scope): ...`, `fix(ui): ...`, `build: ...`).

## Deploy

Cap (the captcha) runs on the radio host from `cap/docker-compose.yml` (Cap + Valkey, bound to 127.0.0.1:3100), separately from the app's deploy; its `ADMIN_KEY` is in `cap/.env` there. The app's `CAP_URL`, `CAP_SITE_KEY` and `CAP_SECRET` are in the app's `.env`; without them the captcha is off (as in `bun run dev`). If Cap is down, email logins fail closed but passkeys still work.

Pushes to `main` trigger `.github/workflows/deploy.yml`: builds the Docker image, pushes `ghcr.io/iesfdlr/radio` (`latest` + commit SHA), joins the tailnet, and runs `deploy.sh ci` on the radio host over Tailscale SSH. `deploy.sh` starts the new container alongside the old one, waits for `Listening` in its logs, SIGTERMs the old one (which drains), points the rathole tunnel at the app, and rolls the tunnel back to AzuraCast if the public site doesn't respond. `doas sh deploy.sh undo` points the tunnel back at AzuraCast manually.
