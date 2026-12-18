// Front door for fdlr.srizan.dev: serves the listener app and passes everything else to AzuraCast,
// but only to people logged in to the radio or to AzuraCast itself.
import http from 'node:http';
import net from 'node:net';
import { handler } from './build/handler.js';
import { list, readSession, SESSION_COOKIE } from './src/lib/server/session.js';

const config = {
	secret: process.env.SESSION_SECRET ?? '',
	domains: list(process.env.ALLOWED_EMAIL_DOMAINS),
	emails: list(process.env.ALLOWED_EMAILS)
};
const azuracast = new URL(process.env.AZURACAST_URL || 'http://127.0.0.1');
const target = { host: azuracast.hostname, port: Number(azuracast.port || 80) };

// Routes of this app; every other path belongs to AzuraCast.
// Pages also answer at <page>/__data.json, which SvelteKit fetches after form actions and navigation.
const APP_ROUTES = /^\/(?:(?:entrar\/?)?(?:__data\.json)?$|nowplaying$|stream$|art\/|_app\/|favicon\.svg$|robots\.txt$)/;
// AzuraCast pages anyone may open, so admins can log in.
const AZURACAST_LOGIN = /^\/(?:login(?:\/|$)|forgot$|recover\/|static\/)/;

/** @param {string | undefined} header @param {string} name */
const getCookie = (header, name) =>
	header
		?.split(/;\s*/)
		.find((part) => part.startsWith(`${name}=`))
		?.slice(name.length + 1);

/** Credentials AzuraCast confirmed, with when to ask again. */
const verified = new Map();

/** Asks AzuraCast whether the request's cookie or API key belongs to one of its users. */
async function isAzuraCastUser(/** @type {http.IncomingHttpHeaders} */ headers) {
	const credentials = Object.fromEntries(
		['cookie', 'x-api-key', 'authorization'].filter((name) => headers[name]).map((name) => [name, String(headers[name])])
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

/** @param {http.IncomingMessage} req @param {string} path */
const mayUseAzuraCast = async (req, path) =>
	AZURACAST_LOGIN.test(path) ||
	readSession(config, getCookie(req.headers.cookie, SESSION_COOKIE)) !== null ||
	(await isAzuraCastUser(req.headers));

const pathOf = (/** @type {http.IncomingMessage} */ req) => new URL(req.url ?? '/', 'http://localhost').pathname;

const server = http.createServer(async (req, res) => {
	const path = pathOf(req);
	if (APP_ROUTES.test(path)) return handler(req, res);

	if (!(await mayUseAzuraCast(req, path))) {
		if (req.method === 'GET' && req.headers.accept?.includes('text/html')) {
			res.writeHead(303, { location: '/entrar' }).end();
		} else {
			res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' }).end('Inicia sesión para escuchar la radio');
		}
		return;
	}

	const upstream = http.request({ ...target, method: req.method, path: req.url, headers: req.headers }, (response) => {
		res.writeHead(response.statusCode ?? 502, response.headers);
		response.pipe(res);
	});
	upstream.on('error', () => (res.headersSent ? res.destroy() : res.writeHead(502).end()));
	res.on('close', () => upstream.destroy()); // stop relaying streams once the listener leaves
	req.pipe(upstream);
});

// AzuraCast's live updates and WebDJ use websockets, which are relayed as raw TCP after the same check.
server.on('upgrade', async (req, socket, head) => {
	if (APP_ROUTES.test(pathOf(req)) || !(await mayUseAzuraCast(req, pathOf(req)))) {
		socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
		return;
	}
	const upstream = net.connect(target.port, target.host, () => {
		let request = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
		for (let i = 0; i < req.rawHeaders.length; i += 2) request += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
		upstream.write(`${request}\r\n`);
		upstream.write(head);
		socket.pipe(upstream).pipe(socket);
	});
	upstream.on('error', () => socket.destroy());
	socket.on('error', () => upstream.destroy());
});

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';
// reusePort lets a new version bind the same port while this one still runs; the kernel
// spreads new connections between them until this one stops listening.
server.listen({ port, host, reusePort: true }, () => console.log(`Listening on http://${host}:${port}`));

// On SIGTERM (a deploy), stop taking new connections but keep playing to current listeners,
// for at most DRAIN_SECONDS; their players then reconnect to the new version.
let draining = false;
const open = new Set();
server.on('connection', (socket) => {
	open.add(socket);
	socket.on('close', () => {
		open.delete(socket);
		if (draining && open.size === 0) process.exit(0);
	});
});
process.on('SIGTERM', () => {
	if (draining) return;
	draining = true;
	const seconds = Number(process.env.DRAIN_SECONDS || 600);
	console.log(`Draining ${open.size} connections for up to ${seconds} s`);
	server.close();
	server.closeIdleConnections();
	if (open.size === 0) process.exit(0);
	setTimeout(() => process.exit(0), seconds * 1000).unref();
});
