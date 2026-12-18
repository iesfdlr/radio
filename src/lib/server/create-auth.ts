// Better Auth setup shared by SvelteKit and server.js (which runs outside the SvelteKit build and
// checks sessions before passing requests to AzuraCast). Both open the same SQLite database.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Database } from 'bun:sqlite';
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { APIError } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import { Resend } from 'resend';
import { isAllowed, type AllowList } from './allow.ts';

export const AUTH_PATH = '/entrar/auth';
export const SESSION_DAYS = 30;
export const CODE_MINUTES = 10;
export const MIN_PASSWORD_LENGTH = 8;

export type AuthOptions = {
	secret: string;
	/** Public origin, such as https://fdlr.srizan.dev. Inferred from requests when missing. */
	origin: string | undefined;
	databasePath: string;
	allow: AllowList;
	resendApiKey: string | undefined;
	mailFrom: string;
	plugins?: BetterAuthPlugin[];
};

export function createAuth({ secret, origin, databasePath, allow, resendApiKey, mailFrom, plugins = [] }: AuthOptions) {
	mkdirSync(dirname(databasePath), { recursive: true });
	const database = new Database(databasePath, { create: true });
	// During a deploy two versions share the file; WAL lets one write while the other reads.
	database.run('PRAGMA journal_mode = WAL');
	database.run('PRAGMA busy_timeout = 5000');

	const resend = resendApiKey ? new Resend(resendApiKey) : null;

	return betterAuth({
		secret,
		baseURL: origin,
		basePath: AUTH_PATH,
		database,
		session: { expiresIn: SESSION_DAYS * 24 * 60 * 60 },
		advanced: { cookiePrefix: 'radio' },
		// Accounts are only created by the first email-code login; a password is added later from /cuenta.
		emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: MIN_PASSWORD_LENGTH },
		databaseHooks: {
			user: {
				create: {
					before: async (user) => {
						if (!isAllowed(allow, user.email)) throw new APIError('FORBIDDEN', { message: 'Email not allowed' });
					}
				}
			}
		},
		plugins: [
			emailOTP({
				otpLength: 6,
				expiresIn: CODE_MINUTES * 60,
				allowedAttempts: 5,
				async sendVerificationOTP({ email, otp }) {
					if (!isAllowed(allow, email)) return;
					if (!resend) {
						console.log(`[login] código para ${email}: ${otp}`);
						return;
					}
					// Loaded here so server.js, which never sends mail, doesn't need React.
					const { renderLoginCode } = await import('./emails/render.ts');
					const { html, text } = await renderLoginCode({ otp, minutes: CODE_MINUTES });
					const { error } = await resend.emails.send({
						from: mailFrom,
						to: email,
						subject: `${otp} es tu código para Radio FDLR`,
						html,
						text
					});
					if (error) throw new Error(`Resend: ${error.message}`);
				}
			}),
			// rpID and origin default to ORIGIN's host (localhost in dev). Registering needs a session.
			passkey({ rpName: 'Radio FDLR' }),
			...plugins
		]
	});
}

export type Auth = ReturnType<typeof createAuth>;

/** The allowed email of the session in these request headers, or null. */
export async function sessionEmail(auth: Auth, allow: AllowList, headers: Headers) {
	const session = await auth.api.getSession({ headers }).catch(() => null);
	const email = session?.user.email;
	// Removing an address or domain from the allow list also ends its sessions.
	return email && isAllowed(allow, email) ? email : null;
}
