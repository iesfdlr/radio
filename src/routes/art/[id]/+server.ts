import { error } from '@sveltejs/kit';
import { fetchArt } from '#lib/server/azuracast.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const response = await fetchArt(params.id).catch(() => null);
	if (!response?.ok) error(404);
	return new Response(response.body, {
		headers: {
			'content-type': response.headers.get('content-type') ?? 'image/jpeg',
			'cache-control': 'private, max-age=86400'
		}
	});
};
