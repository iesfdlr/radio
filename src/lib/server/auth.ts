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

/** The ways this address can log in besides an email code, which always works. */
export async function loginMethods(email: string) {
	const context = await auth.$context;
	const found = await context.internalAdapter.findUserByEmail(email, { includeAccounts: true });
	if (!found) return { password: false, passkey: false };
	const passkeys = await context.adapter.count({ model: 'passkey', where: [{ field: 'userId', value: found.user.id }] });
	return {
		password: found.accounts.some((account) => account.providerId === 'credential' && !!account.password),
		passkey: passkeys > 0
	};
}

export type LoginMethods = Awaited<ReturnType<typeof loginMethods>>;
export const sessionEmail = (headers: Headers) => readSession(auth, allow, headers);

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

// Form actions call auth.api directly, which skips Better Auth's HTTP rate limit, so password
// guesses are limited here: a few failures per address, then a pause.
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; since: number }>();

/** Minutes left before this address may try a password again, or 0. */
export function passwordLocked(email: string) {
	const entry = failures.get(email);
	if (!entry || entry.count < MAX_FAILURES) return 0;
	const left = entry.since + LOCK_MS - Date.now();
	if (left <= 0) return failures.delete(email), 0;
	return Math.ceil(left / 60000);
}

export function recordPasswordFailure(email: string) {
	const now = Date.now();
	for (const [address, entry] of failures) if (now - entry.since >= LOCK_MS) failures.delete(address);
	const entry = failures.get(email) ?? { count: 0, since: now };
	entry.count++;
	failures.set(email, entry);
}

export const clearPasswordFailures = (email: string) => failures.delete(email);
