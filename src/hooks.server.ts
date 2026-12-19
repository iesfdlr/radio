import { building } from '$app/env';
import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { getMigrations } from 'better-auth/db/migration';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { auth, sessionEmail } from '#lib/server/auth.ts';
import { AUTH_PATH } from '#lib/server/create-auth.ts';

const PUBLIC_PATHS = ['/entrar', '/favicon.svg', '/robots.txt'];

// Creates or updates the auth tables before the first request.
export const init: ServerInit = async () => {
	if (building) return;
	const { runMigrations } = await getMigrations(auth.options);
	await runMigrations();
};

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.email = await sessionEmail(event.request.headers);

	const { pathname } = event.url;
	const isPublic =
		PUBLIC_PATHS.includes(pathname) || pathname.startsWith('/_app/') || pathname.startsWith('/cap/') ||
		pathname.startsWith('/stream/') || // private stream links carry their own token
		pathname.startsWith(`${AUTH_PATH}/`);
	if (!event.locals.email && !isPublic) {
		if (event.request.method === 'GET' && event.request.headers.get('accept')?.includes('text/html')) {
			redirect(303, '/entrar');
		}
		return new Response('Inicia sesión para escuchar la radio', { status: 401 });
	}

	// Answers Better Auth's own endpoints under AUTH_PATH (for the browser client, such as passkeys later).
	return svelteKitHandler({ event, resolve, auth, building });
};
