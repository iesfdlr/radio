import { error, json } from '@sveltejs/kit';
import { getNowPlaying } from '#lib/server/azuracast.ts';
import { latestNowPlaying } from '#lib/server/nowplaying.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ fetch }) => {
	const nowPlaying = latestNowPlaying() ?? (await getNowPlaying(fetch));
	if (!nowPlaying) error(502, 'La radio no responde');
	return json(nowPlaying, { headers: { 'cache-control': 'no-store' } });
};
