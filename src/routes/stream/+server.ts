import { relayStream } from '#lib/server/listeners.ts';
import type { RequestHandler } from './$types';

// Relays the Icecast mount, so the audio is only reachable through a logged-in session.
export const GET: RequestHandler = ({ request, locals, getClientAddress }) =>
	relayStream(request, { email: locals.email!, link: null, ip: getClientAddress() });
