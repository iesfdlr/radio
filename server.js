// Front door for fdlr.srizan.dev: serves the listener app and passes everything else to AzuraCast,
// but only to people logged in to the radio or to AzuraCast itself.
/** @import { Server } from 'bun' */
import { server as kit } from './build/server/server.js';
import { list } from './src/lib/server/allow.ts';
import { createAuth, sessionEmail } from './src/lib/server/create-auth.ts';

const azuracast = new URL(process.env.AZURACAST_URL || 'http://127.0.0.1');
// The public origin (https://fdlr.srizan.dev). SvelteKit compares it with the Origin header of form posts.
const origin = process.env.ORIGIN?.replace(/\/$/, '') || undefined;
const allow = { domains: list(process.env.ALLOWED_EMAIL_DOMAINS), emails: list(process.env.ALLOWED_EMAILS) };
// Only reads sessions; logging in happens in SvelteKit, on the same database.
const auth = createAuth({
	secret: process.env.SESSION_SECRET ?? '',
	origin,
	databasePath: process.env.DATABASE_PATH || 'data/radio.sqlite',
	allow,
	resendApiKey: undefined,
	mailFrom: ''
});
const client = `${import.meta.dir}/build/client`;

// Routes of this app; every other path belongs to AzuraCast.
// Pages also answer at <page>/__data.json, which SvelteKit fetches after form actions and navigation.
// Better Auth's endpoints live under /entrar/auth/.
const APP_ROUTES = /^\/(?:entrar\/auth\/|(?:entrar\/?)?(?:__data\.json)?$|(?:cuenta|enlaces)\/?(?:__data\.json)?$|cap\/|nowplaying(?:\/live)?$|stream(?:\/[\w-]+\.mp3)?$|art\/|_app\/|favicon\.svg$|robots\.txt$)/;
// Built files served as they are, without going through SvelteKit.
const STATIC = /^\/(?:_app\/|robots\.txt$)/;
// AzuraCast pages anyone may open, so admins can log in.
const AZURACAST_LOGIN = /^\/(?:login(?:\/|$)|forgot$|recover\/|static\/)/;
// Headers that describe one connection and must not be relayed to the next.
const HOP_BY_HOP = ['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', 'te', 'trailer'];

/** Credentials AzuraCast confirmed, with when to ask again. */
const verified = new Map();

/** Asks AzuraCast whether the request's cookie or API key belongs to one of its users. */
async function isAzuraCastUser(/** @type {Headers} */ headers) {
	const credentials = Object.fromEntries(
		['cookie', 'x-api-key', 'authorization'].filter((name) => headers.has(name)).map((name) => [name, String(headers.get(name))])
	);
	const key = JSON.stringify(credentials);
	if (key === '{}') return false;
	if (verified.get(key) > Date.now()) return true;

	const response = await fetch(new URL('/api/frontend/account/me', azuracast), { headers: credentials }).catch(
		() => null
	);
	if (!response?.ok) return false;
	if (verified.size > 1000) verified.clear();
	verified.set(key, Date.now() + 60_000);
	return true;
}

/** @param {Request} req @param {string} path */
const mayUseAzuraCast = async (req, path) =>
	AZURACAST_LOGIN.test(path) ||
	(await sessionEmail(auth, allow, req.headers)) !== null ||
	(await isAzuraCastUser(req.headers));

/** @param {Headers} headers */
function withoutHopByHop(headers) {
	const copy = new Headers(headers);
	for (const name of HOP_BY_HOP) copy.delete(name);
	return copy;
}

/** @param {URL} url */
async function serveStatic(url) {
	const file = Bun.file(client + decodeURIComponent(url.pathname));
	if (!(await file.exists())) return null;
	const immutable = url.pathname.startsWith('/_app/immutable/');
	return new Response(file, {
		headers: { 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate' }
	});
}

/** @param {Request} req @param {URL} url */
async function proxy(req, url) {
	// decompress: false passes AzuraCast's compressed bodies through untouched, matching its headers.
	// Bun's fetch sends the Host header given here, so AzuraCast still builds links for the public site.
	const response = await fetch(new URL(url.pathname + url.search, azuracast), {
		method: req.method,
		headers: withoutHopByHop(req.headers),
		body: req.body,
		redirect: 'manual',
		decompress: false,
		signal: req.signal // stop relaying streams once the listener leaves
	}).catch(() => null);
	if (!response) return new Response('Bad Gateway', { status: 502 });
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers: withoutHopByHop(response.headers)
	});
}

/**
 * @typedef {{ url: string, headers: Record<string, string>, protocols: string[], upstream?: WebSocket, queue: (string | Buffer)[] }} Relay
 */

/** @param {Request} req @param {URL} url @param {Server<Relay>} server */
function upgrade(req, url, server) {
	const target = new URL(url.pathname + url.search, azuracast);
	target.protocol = target.protocol === 'https:' ? 'wss:' : 'ws:';
	const headers = Object.fromEntries(
		['cookie', 'authorization', 'x-api-key', 'origin', 'user-agent', 'host']
			.filter((name) => req.headers.has(name))
			.map((name) => [name, String(req.headers.get(name))])
	);
	const protocols = (req.headers.get('sec-websocket-protocol') ?? '').split(',').map((p) => p.trim()).filter(Boolean);
	const accepted = server.upgrade(req, {
		data: { url: target.href, headers, protocols, queue: [] },
		headers: protocols.length ? { 'sec-websocket-protocol': protocols[0] } : undefined
	});
	return accepted ? undefined : new Response('Expected a websocket', { status: 400 });
}

// AzuraCast's live updates and WebDJ use websockets, which are relayed message by message after the same check.
/** @type {import('bun').WebSocketHandler<Relay>} */
const websocket = {
	open(ws) {
		const { url, headers, protocols } = ws.data;
		const upstream = new WebSocket(url, { headers, protocols });
		upstream.binaryType = 'nodebuffer';
		ws.data.upstream = upstream;
		upstream.addEventListener('open', () => {
			for (const message of ws.data.queue) upstream.send(message);
			ws.data.queue = [];
		});
		upstream.addEventListener('message', (event) => ws.send(event.data));
		upstream.addEventListener('close', (event) => ws.close(event.code === 1005 ? 1000 : event.code, event.reason));
		upstream.addEventListener('error', () => ws.close(1011));
	},
	message(ws, message) {
		const { upstream } = ws.data;
		if (upstream?.readyState === WebSocket.OPEN) upstream.send(message);
		else ws.data.queue.push(message);
	},
	close(ws) {
		ws.data.upstream?.close();
	}
};

await kit.init({ env: Bun.env, read: (file) => Bun.file(`${client}/${file}`).stream() });

const server = Bun.serve({
	port: Number(process.env.PORT || 3000),
	hostname: process.env.HOST || '0.0.0.0',
	// reusePort lets a new version bind the same port while this one still runs; the kernel
	// spreads new connections between them until this one stops listening.
	reusePort: true,
	websocket,
	async fetch(req, server) {
		const url = new URL(req.url);
		const path = url.pathname;

		if (APP_ROUTES.test(path)) {
			if (STATIC.test(path)) {
				const file = await serveStatic(url);
				if (file) return file;
			}
			// The audio relay and the now-playing feed stay open as long as someone listens.
			if (path.startsWith('/stream') || path === '/nowplaying/live') server.timeout(req, 0);
			const request = origin ? new Request(origin + path + url.search, req) : req;
			return kit.respond(request, {
				platform: { server },
				getClientAddress: () => server.requestIP(req)?.address ?? ''
			});
		}

		if (!(await mayUseAzuraCast(req, path))) {
			if (req.headers.get('upgrade')) return new Response('Unauthorized', { status: 401 });
			if (req.method === 'GET' && req.headers.get('accept')?.includes('text/html')) {
				return new Response(null, { status: 303, headers: { location: '/entrar' } });
			}
			return new Response('Inicia sesión para escuchar la radio', {
				status: 401,
				headers: { 'content-type': 'text/plain; charset=utf-8' }
			});
		}

		if (req.headers.get('upgrade')?.toLowerCase() === 'websocket') return upgrade(req, url, server);
		server.timeout(req, 0); // AzuraCast streams audio and long polls
		return proxy(req, url);
	}
});
console.log(`Listening on ${server.url}`);

// On SIGTERM (a deploy), stop taking new connections but keep playing to current listeners,
// for at most DRAIN_SECONDS; their players then reconnect to the new version.
let draining = false;
process.on('SIGTERM', async () => {
	if (draining) return;
	draining = true;
	const seconds = Number(process.env.DRAIN_SECONDS || 600);
	console.log(`Draining ${server.pendingRequests + server.pendingWebSockets} connections for up to ${seconds} s`);
	// Kept referenced: a stopping server no longer holds the process open by itself.
	setTimeout(() => process.exit(0), seconds * 1000);
	await server.stop();
	process.exit(0);
});
