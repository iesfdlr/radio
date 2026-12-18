import type { LayoutServerLoad } from './$types';

// Every page in (app) needs a session; hooks.server.ts redirects to /entrar without one.
export const load: LayoutServerLoad = ({ locals }) => ({ email: locals.email! });
