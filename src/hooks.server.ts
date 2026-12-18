import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { readSession, SESSION_COOKIE } from '#lib/server/auth.ts';

const PUBLIC_PATHS = ['/entrar', '/favicon.svg', '/robots.txt'];

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.email = readSession(event.cookies.get(SESSION_COOKIE));

	const { pathname } = event.url;
	const isPublic = PUBLIC_PATHS.includes(pathname) || pathname.startsWith('/_app/');
	if (!event.locals.email && !isPublic) {
		if (event.request.method === 'GET' && event.request.headers.get('accept')?.includes('text/html')) {
			redirect(303, '/entrar');
		}
		return new Response('Inicia sesión para escuchar la radio', { status: 401 });
	}

	return resolve(event);
};
