// Plain JS so both SvelteKit and server.js (outside the SvelteKit build) can read sessions.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'radio_session';

/**
 * @typedef {{ secret: string, domains: string[], emails: string[] }} AuthConfig
 */

/** @param {string | undefined} value */
export const list = (value) =>
	(value ?? '')
		.split(',')
		.map((item) => item.trim().toLowerCase())
		.filter(Boolean);

/** @param {string} secret @param {string} value */
export const sign = (secret, value) => createHmac('sha256', secret).update(value).digest('base64url');

/** @param {string} a @param {string} b */
export const equal = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** @param {AuthConfig} config @param {string} email */
export const isAllowed = (config, email) =>
	config.emails.includes(email) || config.domains.includes(email.split('@')[1]);

/** @param {AuthConfig} config @param {string} email @param {number} expires */
export function createSession(config, email, expires) {
	const payload = `${Buffer.from(email).toString('base64url')}.${expires}`;
	return `${payload}.${sign(config.secret, payload)}`;
}

/**
 * Returns the email in a valid session cookie, or null.
 * @param {AuthConfig} config
 * @param {string | undefined} cookie
 */
export function readSession(config, cookie) {
	const [user, expires, signature] = cookie?.split('.') ?? [];
	if (!user || !expires || !signature) return null;
	if (!equal(signature, sign(config.secret, `${user}.${expires}`)) || Number(expires) < Date.now()) return null;
	const email = Buffer.from(user, 'base64url').toString();
	// Removing an address or domain from the allow list also ends its sessions.
	return isAllowed(config, email) ? email : null;
}
