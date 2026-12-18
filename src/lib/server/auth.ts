import { randomInt } from 'node:crypto';
import { Resend } from 'resend';
import {
	ALLOWED_EMAIL_DOMAINS,
	ALLOWED_EMAILS,
	MAIL_FROM,
	RESEND_API_KEY,
	SESSION_SECRET
} from '$app/env/private';
import * as session from './session.js';

export { SESSION_COOKIE } from './session.js';
export const SESSION_DAYS = 30;

const config = { secret: SESSION_SECRET, domains: ALLOWED_EMAIL_DOMAINS, emails: ALLOWED_EMAILS };

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

// The pending code travels in a cookie (CODE_COOKIE), signed so only this server can make one.
// That way a code sent by one running version still works on the next one during a deploy.
// These maps only rate-limit, so losing them on restart is harmless.
export const CODE_COOKIE = 'radio_code';
export const CODE_TTL_S = CODE_TTL_MS / 1000;
const lastSent = new Map<string, number>();
const attempts = new Map<string, { count: number; expires: number }>();

const sign = (value: string) => session.sign(SESSION_SECRET, value);

export function normalizeEmail(value: unknown) {
	const email = String(value ?? '').trim().toLowerCase();
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export const isAllowed = (email: string) => session.isAllowed(config, email);

const resend = RESEND_API_KEY ? new Resend(RESEND_API_KEY) : null;

/**
 * Emails a new code, unless one went out to this address less than a minute ago.
 * Returns the token to keep in CODE_COOKIE, or the seconds to wait.
 */
export async function sendCode(email: string): Promise<{ token: string } | { wait: number }> {
	const now = Date.now();
	const sentAt = lastSent.get(email) ?? 0;
	if (now - sentAt < RESEND_AFTER_MS) return { wait: Math.ceil((RESEND_AFTER_MS - (now - sentAt)) / 1000) };
	for (const [address, time] of lastSent) if (now - time >= RESEND_AFTER_MS) lastSent.delete(address);
	lastSent.set(email, now);

	const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
	const expires = now + CODE_TTL_MS;
	const token = `${expires}.${sign(`${email}:${code}:${expires}`)}`;

	if (!resend) {
		console.log(`[login] código para ${email}: ${code}`);
		return { token };
	}
	const { error } = await resend.emails.send({
		from: MAIL_FROM,
		to: email,
		subject: `${code} es tu código para Radio FDLR`,
		text: `Tu código para escuchar Radio IES Fernando de los Ríos es ${code}.\n\nCaduca en 10 minutos. Si no lo has pedido tú, ignora este correo.`
	});
	if (error) {
		lastSent.delete(email);
		throw new Error(`Resend: ${error.message}`);
	}
	return { token };
}

export function checkCode(email: string, code: string, token: string | undefined) {
	const [expires, hash] = token?.split('.') ?? [];
	const now = Date.now();
	if (!hash || Number(expires) < now) return false;
	for (const [key, entry] of attempts) if (entry.expires < now) attempts.delete(key);
	const tries = attempts.get(hash) ?? { count: 0, expires: Number(expires) };
	if (tries.count >= MAX_ATTEMPTS) return false;
	tries.count++;
	attempts.set(hash, tries);
	if (!session.equal(hash, sign(`${email}:${code.replace(/\D/g, '')}:${expires}`))) return false;
	tries.count = MAX_ATTEMPTS; // a code works once
	return true;
}

export const createSession = (email: string) =>
	session.createSession(config, email, Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

export const readSession = (cookie: string | undefined) => session.readSession(config, cookie);
