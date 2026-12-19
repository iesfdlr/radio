// Now-playing updates as Server-Sent Events, for the player's EventSource. Each message is a
// NowPlaying, the same JSON /nowplaying returns.
import { onShutdown, subscribe } from '#lib/server/nowplaying.ts';
import type { RequestHandler } from './$types';

const PING_MS = 15_000; // keeps proxies and the tunnel from closing a quiet connection

export const GET: RequestHandler = ({ request }) => {
	const encoder = new TextEncoder();
	let cleanup = () => {};

	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			const send = (text: string) => {
				try {
					controller.enqueue(encoder.encode(text));
				} catch {
					cleanup();
				}
			};
			const close = () => {
				cleanup();
				try {
					controller.close();
				} catch {}
			};

			// Tell EventSource to wait a little before reconnecting (a deploy, a network blip).
			send('retry: 3000\n\n');
			const unsubscribe = subscribe((nowPlaying) => send(`data: ${JSON.stringify(nowPlaying)}\n\n`));
			const ping = setInterval(() => send(': ping\n\n'), PING_MS);
			const unshutdown = onShutdown(close);
			request.signal.addEventListener('abort', close, { once: true });

			cleanup = () => {
				cleanup = () => {};
				unsubscribe();
				unshutdown();
				clearInterval(ping);
			};
		},
		cancel() {
			cleanup();
		}
	});

	return new Response(body, {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-store',
			'x-accel-buffering': 'no'
		}
	});
};
