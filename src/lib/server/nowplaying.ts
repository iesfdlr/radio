// Now-playing updates, pushed. One connection to AzuraCast's live feed (Centrifugo over SSE, the
// "high-performance now playing updates" setting) serves every listener: each update is turned
// into our NowPlaying once and sent to the browsers listening on /nowplaying/live.
//
// Centrifugo refuses channel names with non-ASCII characters, so a station whose short name has
// one (say an accent) gets no feed; then, and whenever the feed is down, AzuraCast is polled.
import { dev } from '$app/env';
import { AZURACAST_URL, STATION } from '$app/env/private';
import { getNowPlaying, toNowPlaying } from '#lib/server/azuracast.ts';
import type { NowPlaying } from '#lib/types.ts';

type Listener = (nowPlaying: NowPlaying) => void;

const CHANNEL = `station:${STATION}`;
const POLL_MS = 10_000;
const SILENCE_MS = 60_000; // Centrifugo pings every 25 s; nothing for this long means the feed is gone
const LINGER_MS = 30_000; // keep the feed a little after the last browser leaves, for page reloads

const listeners = new Set<Listener>();
// The last update, with when it arrived (local clock) and AzuraCast's clock minus ours.
let latest: { data: NowPlaying; at: number } | null = null;
let running: AbortController | null = null;
let lingerTimer: ReturnType<typeof setTimeout> | undefined;
let warned = false;

/** The latest data with `elapsed` brought up to now, or null if there is none yet. */
export function latestNowPlaying(): NowPlaying | null {
	if (!running || !latest) return null;
	const { data, at } = latest;
	const elapsed = Math.min(data.current.duration, data.current.elapsed + (Date.now() - at) / 1000);
	return { ...data, current: { ...data.current, elapsed } };
}

/** Calls `listener` with every update, starting with the latest one. Returns the unsubscriber. */
export function subscribe(listener: Listener) {
	listeners.add(listener);
	clearTimeout(lingerTimer);
	if (!running) start();
	const now = latestNowPlaying();
	if (now) listener(now);
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) lingerTimer = setTimeout(stop, LINGER_MS);
	};
}

function stop() {
	running?.abort();
	running = null;
	latest = null;
}

// Updates can need a cover lookup first; a slow one must not overwrite a newer one.
let sequence = 0;
async function publish(raw: any, azuraNow: number | null) {
	const mine = ++sequence;
	const data = await toNowPlaying(raw).catch(() => null);
	if (!data || mine !== sequence || !running) return;
	// A cached update can be older than the song's progress: count from when the song started.
	if (azuraNow && raw.now_playing?.played_at) {
		data.current.elapsed = Math.min(data.current.duration, Math.max(0, azuraNow - raw.now_playing.played_at));
	}
	latest = { data, at: Date.now() };
	for (const listener of listeners) listener(data);
}

function start() {
	const controller = new AbortController();
	running = controller;
	(async () => {
		let failures = 0;
		while (!controller.signal.aborted) {
			const subscribed = await follow(controller.signal).catch(() => false);
			if (controller.signal.aborted) break;
			if (subscribed) {
				// The feed ended after working (a restart, a network blip): rejoin it straight away.
				failures = 0;
				await sleep(1000, controller.signal);
				continue;
			}
			// No feed (refused channel, AzuraCast down or restarting): poll for a while, then retry it.
			const until = Date.now() + Math.min(30_000 * 2 ** failures++, 10 * 60_000);
			while (!controller.signal.aborted && Date.now() < until) {
				const data = await getNowPlaying(fetch);
				if (data && !controller.signal.aborted) {
					sequence++;
					latest = { data, at: Date.now() };
					for (const listener of listeners) listener(data);
				}
				await sleep(POLL_MS, controller.signal);
			}
		}
	})();
}

/** Reads AzuraCast's live feed until it ends. Resolves whether the station's channel was joined. */
async function follow(signal: AbortSignal): Promise<boolean> {
	const params = new URLSearchParams({ cf_connect: JSON.stringify({ subs: { [CHANNEL]: { recover: true } } }) });
	const watchdog = new AbortController();
	const response = await fetch(`${AZURACAST_URL}/api/live/nowplaying/sse?${params}`, {
		headers: { accept: 'text/event-stream' },
		signal: AbortSignal.any([signal, watchdog.signal])
	});
	if (!response.ok || !response.body) return false;

	let subscribed = false;
	let silence = setTimeout(() => watchdog.abort(), SILENCE_MS);
	let buffer = '';
	try {
		for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
			clearTimeout(silence);
			silence = setTimeout(() => watchdog.abort(), SILENCE_MS);
			buffer += chunk;
			let end: number;
			while ((end = buffer.indexOf('\n\n')) !== -1) {
				const event = buffer.slice(0, end);
				buffer = buffer.slice(end + 2);
				const data = event
					.split('\n')
					.filter((line) => line.startsWith('data:'))
					.map((line) => line.slice(5).trimStart())
					.join('\n');
				if (!data) continue;
				const message = JSON.parse(data);

				if (message.connect) {
					const sub = message.connect.subs?.[CHANNEL];
					if (!sub) {
						if (!warned) {
							warned = true;
							console.warn(`[nowplaying] AzuraCast no acepta el canal ${CHANNEL}; se consulta cada ${POLL_MS / 1000} s`);
						}
						return false;
					}
					subscribed = true;
					const time = message.connect.time ? message.connect.time / 1000 : null;
					const publications = sub.publications ?? [];
					if (publications.length) publish(publications.at(-1).data.np, time);
					else publish(await (await fetch(`${AZURACAST_URL}/api/nowplaying/${encodeURIComponent(STATION)}`)).json(), null);
				} else if (message.pub?.data?.np) {
					publish(message.pub.data.np, message.pub.data.current_time ?? null);
				}
			}
		}
	} finally {
		clearTimeout(silence);
	}
	return subscribed;
}

const sleep = (ms: number, signal: AbortSignal) =>
	new Promise<void>((resolve) => {
		const timer = setTimeout(resolve, ms);
		signal.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true });
	});

// Browsers keep these connections open, which would hold a draining server (see server.js) for
// its whole drain time. End them on SIGTERM: EventSource reconnects, to the new version.
const closers = new Set<() => void>();
export function onShutdown(close: () => void) {
	closers.add(close);
	return () => closers.delete(close);
}
if (!dev) {
	process.once('SIGTERM', () => {
		for (const close of closers) close();
	});
}
