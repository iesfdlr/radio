// Passes the captcha widget's calls to Cap, which only listens on localhost. Only the endpoints a
// visitor's browser needs get through; siteverify and the dashboard stay private.
import { error } from '@sveltejs/kit';
import { captcha } from '#lib/server/captcha.ts';
import type { RequestHandler } from './$types';

const WIDGET_ACTIONS = new Set(['challenge', 'redeem', 'report', 'sync', 'trust']);

export const POST: RequestHandler = async ({ params, request, getClientAddress }) => {
	if (!captcha || params.siteKey !== captcha.siteKey || !WIDGET_ACTIONS.has(params.action)) error(404);
	const response = await fetch(`${captcha.url}/${params.siteKey}/${params.action}`, {
		method: 'POST',
		headers: {
			'content-type': request.headers.get('content-type') ?? 'application/json',
			'user-agent': request.headers.get('user-agent') ?? '',
			'accept-language': request.headers.get('accept-language') ?? '',
			'x-forwarded-for': getClientAddress()
		},
		body: await request.arrayBuffer(),
		signal: AbortSignal.timeout(10_000)
	}).catch(() => error(502, 'Captcha no disponible'));
	return new Response(response.body, {
		status: response.status,
		headers: { 'content-type': response.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' }
	});
};
