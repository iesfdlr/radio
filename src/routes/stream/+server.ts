import { error } from '@sveltejs/kit';
import { STREAM_URL } from '$app/env/private';
import type { RequestHandler } from './$types';

// Relays the Icecast mount, so the audio is only reachable through a logged-in session.
export const GET: RequestHandler = async ({ request }) => {
	const upstream = await fetch(STREAM_URL, { signal: request.signal }).catch(() => null);
	if (!upstream?.ok || !upstream.body) error(502, 'La emisión no está disponible');
	return new Response(upstream.body, {
		headers: {
			'content-type': upstream.headers.get('content-type') ?? 'audio/mpeg',
			'cache-control': 'no-store'
		}
	});
};
