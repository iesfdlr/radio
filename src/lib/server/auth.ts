import { building } from '$app/env';
import { getRequestEvent } from '$app/server';
import {
	ALLOWED_EMAIL_DOMAINS,
	ALLOWED_EMAILS,
	DATABASE_PATH,
	MAIL_FROM,
	ORIGIN,
	RESEND_API_KEY,
	SESSION_SECRET
} from '$app/env/private';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { isAllowed as allowed } from './allow.ts';
import { createAuth, sessionEmail as readSession } from './create-auth.ts';

export const allow = { domains: ALLOWED_EMAIL_DOMAINS, emails: ALLOWED_EMAILS };

// The build loads this module without real settings; it then gets a throwaway secret and database.
export const auth = createAuth({
	secret: building ? 'build'.repeat(8) : SESSION_SECRET,
	origin: ORIGIN,
	databasePath: building ? ':memory:' : DATABASE_PATH,
	allow,
	resendApiKey: RESEND_API_KEY,
	mailFrom: MAIL_FROM,
	// Lets form actions set and clear the session cookie. Must stay the last plugin.
	plugins: [sveltekitCookies(getRequestEvent)]
});

export const isAllowed = (email: string) => allowed(allow, email);
export const sessionEmail = (headers: Headers) => readSession(auth, allow, headers);

export function normalizeEmail(value: unknown) {
	const email = String(value ?? '').trim().toLowerCase();
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

// Each new code replaces the previous one, so a quick second request would invalidate the code
// already on its way. Losing this map on a restart is harmless.
const RESEND_AFTER_MS = 60 * 1000;
const lastSent = new Map<string, number>();

/** Seconds to wait before another code may go to this address, or 0 after recording a send now. */
export function claimSend(email: string) {
	const now = Date.now();
	const sentAt = lastSent.get(email) ?? 0;
	if (now - sentAt < RESEND_AFTER_MS) return Math.ceil((RESEND_AFTER_MS - (now - sentAt)) / 1000);
	for (const [address, time] of lastSent) if (now - time >= RESEND_AFTER_MS) lastSent.delete(address);
	lastSent.set(email, now);
	return 0;
}

export const releaseSend = (email: string) => lastSent.delete(email);
