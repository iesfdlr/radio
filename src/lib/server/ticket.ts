// After the captcha, /entrar hands back a ticket for that email, so the next steps (sending a code,
// trying a password) don't need a second captcha. It is signed rather than stored, so both app
// versions accept it during a deploy.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { SESSION_SECRET } from '$app/env/private';

const TICKET_MINUTES = 15;

const sign = (email: string, expires: number) =>
	createHmac('sha256', SESSION_SECRET).update(`login-ticket:${email}:${expires}`).digest('base64url');

export function issueTicket(email: string) {
	const expires = Date.now() + TICKET_MINUTES * 60 * 1000;
	return `${expires}.${sign(email, expires)}`;
}

export function checkTicket(email: string, ticket: string) {
	const [time, signature = ''] = ticket.split('.');
	const expires = Number(time);
	if (!Number.isSafeInteger(expires) || expires < Date.now()) return false;
	const expected = Buffer.from(sign(email, expires));
	const given = Buffer.from(signature);
	return given.length === expected.length && timingSafeEqual(given, expected);
}
