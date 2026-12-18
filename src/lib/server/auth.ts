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

type PendingCode = { hash: string; expires: number; sentAt: number; attempts: number };
const pending = new Map<string, PendingCode>();

const sign = (value: string) => session.sign(SESSION_SECRET, value);

export function normalizeEmail(value: unknown) {
	const email = String(value ?? '').trim().toLowerCase();
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export const isAllowed = (email: string) => session.isAllowed(config, email);

const resend = RESEND_API_KEY ? new Resend(RESEND_API_KEY) : null;

/** Sends a new code unless one went out less than a minute ago. Returns seconds to wait, or 0. */
export async function sendCode(email: string) {
	const now = Date.now();
	const existing = pending.get(email);
	if (existing && now - existing.sentAt < RESEND_AFTER_MS) {
		return Math.ceil((RESEND_AFTER_MS - (now - existing.sentAt)) / 1000);
	}

	const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
	pending.set(email, { hash: sign(`${email}:${code}`), expires: now + CODE_TTL_MS, sentAt: now, attempts: 0 });

	if (!resend) {
		console.log(`[login] código para ${email}: ${code}`);
		return 0;
	}
	const { error } = await resend.emails.send({
		from: MAIL_FROM,
		to: email,
		subject: `${code} es tu código para Radio FDLR`,
		text: `Tu código para escuchar Radio IES Fernando de los Ríos es ${code}.\n\nCaduca en 10 minutos. Si no lo has pedido tú, ignora este correo.`
	});
	if (error) throw new Error(`Resend: ${error.message}`);
	return 0;
}

export function checkCode(email: string, code: string) {
	const entry = pending.get(email);
	if (!entry || entry.expires < Date.now() || entry.attempts >= MAX_ATTEMPTS) {
		pending.delete(email);
		return false;
	}
	entry.attempts++;
	if (!session.equal(entry.hash, sign(`${email}:${code.replace(/\D/g, '')}`))) return false;
	pending.delete(email);
	return true;
}

export const createSession = (email: string) =>
	session.createSession(config, email, Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

export const readSession = (cookie: string | undefined) => session.readSession(config, cookie);
