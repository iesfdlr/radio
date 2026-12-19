// Who listens, and the private stream links that let other software (VLC, a radio app, a smart speaker)
// play the station without a browser session. Lives in the same SQLite file as Better Auth's tables.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Database } from 'bun:sqlite';
import { error } from '@sveltejs/kit';
import { building } from '$app/env';
import { DATABASE_PATH, STREAM_URL } from '$app/env/private';
import { isAllowed } from './auth.ts';

export const MAX_LINKS = 10;
// An open listen updates seen_at this often. One not seen for two beats is over: its process died
// (a deploy that ran out of drain time, a crash) without writing ended_at.
const BEAT_MS = 60_000;
const STALE_MS = 2 * BEAT_MS;

const databasePath = building ? ':memory:' : DATABASE_PATH;
if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });
const db = new Database(databasePath, { create: true });
db.run('PRAGMA journal_mode = WAL');
db.run('PRAGMA busy_timeout = 5000');
db.run(`CREATE TABLE IF NOT EXISTS stream_link (
	id TEXT PRIMARY KEY,
	user_id TEXT NOT NULL,
	name TEXT NOT NULL,
	token_hash TEXT NOT NULL UNIQUE,
	hint TEXT NOT NULL,
	created_at INTEGER NOT NULL,
	last_used_at INTEGER
)`);
db.run('CREATE INDEX IF NOT EXISTS stream_link_user ON stream_link (user_id)');
// link_id is null for the web player. Rows outlive deleted links, as history.
db.run(`CREATE TABLE IF NOT EXISTS listen (
	id INTEGER PRIMARY KEY,
	email TEXT NOT NULL,
	link_id TEXT,
	started_at INTEGER NOT NULL,
	seen_at INTEGER NOT NULL,
	ended_at INTEGER,
	ip TEXT,
	user_agent TEXT
)`);
db.run('CREATE INDEX IF NOT EXISTS listen_link ON listen (link_id)');
db.run('CREATE INDEX IF NOT EXISTS listen_started ON listen (started_at)');

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export type StreamLink = {
	id: string;
	name: string;
	/** The token's last characters, to tell links apart once the full URL is gone. */
	hint: string;
	createdAt: Date;
	lastUsedAt: Date | null;
	/** Total time listened through this link, in seconds. */
	listened: number;
	/** Connections playing right now. */
	active: number;
};

type LinkRow = { id: string; name: string; hint: string; created_at: number; last_used_at: number | null; listened: number; active: number };

const listQuery = db.query<LinkRow, [number, string]>(`
	SELECT l.id, l.name, l.hint, l.created_at, l.last_used_at,
		COALESCE(SUM(COALESCE(s.ended_at, s.seen_at) - s.started_at), 0) AS listened,
		COALESCE(SUM(s.id IS NOT NULL AND s.ended_at IS NULL AND s.seen_at > ?1), 0) AS active
	FROM stream_link l LEFT JOIN listen s ON s.link_id = l.id
	WHERE l.user_id = ?2
	GROUP BY l.id
	ORDER BY l.created_at DESC`);

export function listLinks(userId: string): StreamLink[] {
	return listQuery.all(Date.now() - STALE_MS, userId).map((row) => ({
		id: row.id,
		name: row.name,
		hint: row.hint,
		createdAt: new Date(row.created_at),
		lastUsedAt: row.last_used_at ? new Date(row.last_used_at) : null,
		listened: Math.round(row.listened / 1000),
		active: row.active
	}));
}

const countQuery = db.query<{ n: number }, [string]>('SELECT COUNT(*) AS n FROM stream_link WHERE user_id = ?');
const insertLink = db.query(
	'INSERT INTO stream_link (id, user_id, name, token_hash, hint, created_at) VALUES (?, ?, ?, ?, ?, ?)'
);

/** Makes a link and returns its token, which is stored only as a hash: this is the one chance to show it. */
export function createLink(userId: string, name: string) {
	if (countQuery.get(userId)!.n >= MAX_LINKS) return null;
	const token = randomBytes(24).toString('base64url');
	insertLink.run(randomUUID(), userId, name, hash(token), token.slice(-4), Date.now());
	return token;
}

const deleteQuery = db.query('DELETE FROM stream_link WHERE id = ? AND user_id = ?');
/** Removes a link; anything still playing through it stops at its next heartbeat. */
export const deleteLink = (userId: string, id: string) => deleteQuery.run(id, userId).changes > 0;

type Owner = { id: string; name: string; email: string };
// Prepared on first use (db.query caches it): Better Auth creates "user" in init, after this module loads.
const owner = (where: 'token_hash' | 'id', value: string) =>
	db
		.query<Owner, [string]>(`SELECT l.id, l.name, u.email FROM stream_link l JOIN "user" u ON u.id = l.user_id WHERE l.${where} = ?`)
		.get(value);
const allowed = (found: Owner | null) => (found && isAllowed(found.email) ? found : null);
const ownerById = (id: string) => allowed(owner('id', id));

/** The link a token belongs to, if its owner may still listen. */
export const linkByToken = (token: string) => allowed(owner('token_hash', hash(token)));

const touchLink = db.query('UPDATE stream_link SET last_used_at = ? WHERE id = ?');
const startListen = db.query<{ id: number }, [string, string | null, number, number, string, string | null]>(
	'INSERT INTO listen (email, link_id, started_at, seen_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?) RETURNING id'
);
const beat = db.query('UPDATE listen SET seen_at = ? WHERE id = ?');
const endListen = db.query('UPDATE listen SET seen_at = ?1, ended_at = ?1 WHERE id = ?2');

export type Listener = { email: string; link: { id: string; name: string } | null; ip: string };

/**
 * Relays the Icecast mount to one listener and records the listen. Players that ask for ICY metadata
 * (Icy-MetaData: 1) get it, so they show the song titles.
 */
export async function relayStream(request: Request, listener: Listener) {
	const stop = new AbortController();
	// Icecast sees this app as its only client. Pass on who is really listening, so AzuraCast's listener
	// stats show their player, and their IP where its Icecast trusts X-Forwarded-For from this host.
	const headers = new Headers();
	const icy = request.headers.get('icy-metadata');
	if (icy) headers.set('icy-metadata', icy);
	const agent = request.headers.get('user-agent');
	if (agent) headers.set('user-agent', agent);
	if (listener.ip) headers.set('x-forwarded-for', listener.ip);
	const upstream = await fetch(STREAM_URL, { headers, signal: AbortSignal.any([request.signal, stop.signal]) }).catch(
		() => null
	);
	if (!upstream?.ok || !upstream.body) error(502, 'La emisión no está disponible');

	const now = Date.now();
	const via = listener.link ? `el enlace «${listener.link.name}»` : 'la web';
	if (listener.link) touchLink.run(now, listener.link.id);
	const { id } = startListen.get(
		listener.email,
		listener.link?.id ?? null,
		now,
		now,
		listener.ip,
		request.headers.get('user-agent')
	)!;
	console.log(`[escucha] ${listener.email} empieza por ${via}`);

	const heartbeat = setInterval(() => {
		beat.run(Date.now(), id);
		// A deleted link, or an owner taken off the allow list, stops playing here.
		if (listener.link && !ownerById(listener.link.id)) stop.abort();
	}, BEAT_MS);
	let ended = false;
	const end = () => {
		if (ended) return;
		ended = true;
		clearInterval(heartbeat);
		endListen.run(Date.now(), id);
		console.log(`[escucha] ${listener.email} termina por ${via} (${Math.round((Date.now() - now) / 60000)} min)`);
	};
	request.signal.addEventListener('abort', end, { once: true });

	const reader = upstream.body.getReader();
	const body = new ReadableStream<Uint8Array>({
		async pull(controller) {
			try {
				const { done, value } = await reader.read();
				if (done) {
					end();
					controller.close();
				} else controller.enqueue(value);
			} catch (reason) {
				end();
				controller.error(reason);
			}
		},
		cancel(reason) {
			end();
			return reader.cancel(reason);
		}
	});

	const response = new Headers({
		'content-type': upstream.headers.get('content-type') ?? 'audio/mpeg',
		'cache-control': 'no-store'
	});
	for (const [name, value] of upstream.headers) {
		if (name.startsWith('icy-') || name === 'ice-audio-info') response.set(name, value);
	}
	return new Response(body, { headers: response });
}
