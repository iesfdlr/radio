import { error } from '@sveltejs/kit';
import { linkByToken, relayStream } from '#lib/server/listeners.ts';
import type { RequestHandler } from './$types';

// The stream for other software, through a private link from /enlaces: the token in the URL stands in
// for the session. Public in hooks.server.ts.
export const GET: RequestHandler = ({ request, params, getClientAddress }) => {
	const link = linkByToken(params.token);
	if (!link) error(404, 'Este enlace no existe o ya no funciona');
	return relayStream(request, { email: link.email, link, ip: getClientAddress() });
};

// Players probe with HEAD before playing; answer without opening the stream or counting a listen.
export const HEAD: RequestHandler = ({ params }) =>
	new Response(null, {
		status: linkByToken(params.token) ? 200 : 404,
		headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' }
	});
