// Logging in starts with the email and the captcha. The next step offers the methods that account
// has set up (passkey, password); an email code always works and is sent straight away to accounts
// with nothing else.
import { fail, redirect, type Cookies } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import {
	auth,
	claimSend,
	clearPasswordFailures,
	isAllowed,
	loginMethods,
	passwordLocked,
	recordPasswordFailure,
	releaseSend
} from '#lib/server/auth.ts';
import { captcha, verifyCaptcha } from '#lib/server/captcha.ts';
import { continueForm, loginMethod, parseForm, passwordSignInForm, sendCodeForm, verifyCodeForm } from '#lib/server/forms.ts';
import { checkTicket, issueTicket } from '#lib/server/ticket.ts';
import { METHOD_COOKIE, METHOD_COOKIE_MAX_AGE, type LoginMethod } from '#lib/login-method.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies }) => {
	if (locals.email) redirect(303, '/');
	return {
		method: loginMethod.parse(cookies.get(METHOD_COOKIE)),
		captchaSiteKey: captcha?.siteKey ?? null
	};
};

const remember = (cookies: Cookies, method: LoginMethod) =>
	cookies.set(METHOD_COOKIE, method, { path: '/', maxAge: METHOD_COOKIE_MAX_AGE, httpOnly: false });

const notAllowed = (email: string) =>
	fail(403, { step: 'email' as const, email, error: 'Este correo no tiene acceso. Usa tu correo del instituto.' });

const startOver = (email: string) =>
	fail(400, { step: 'email' as const, email, error: 'Ha pasado demasiado tiempo. Vuelve a escribir tu correo.' });

async function sendCode(email: string, ticket: string) {
	const wait = claimSend(email);
	if (wait) {
		return { step: 'code' as const, email, ticket, notice: `Ya te enviamos un código. Puedes pedir otro en ${wait} s.` };
	}
	try {
		await auth.api.sendVerificationOTP({ body: { email, type: 'sign-in' } });
	} catch (error) {
		releaseSend(email);
		console.error('[login] no se pudo enviar el correo', error);
		return fail(500, { step: 'email' as const, email, error: 'No pudimos enviar el correo. Inténtalo más tarde.' });
	}
	return { step: 'code' as const, email, ticket };
}

export const actions: Actions = {
	continue: async ({ request }) => {
		const form = await parseForm(request, continueForm);
		if (!form.success) return fail(400, { step: 'email' as const, email: form.raw('email'), error: form.message });
		const { email } = form.data;
		if (!isAllowed(email)) return notAllowed(email);
		if (!(await verifyCaptcha(form.data['cap-token']))) {
			return fail(400, { step: 'email' as const, email, error: 'Confirma que eres una persona antes de continuar.' });
		}

		const ticket = issueTicket(email);
		const methods = await loginMethods(email);
		if (!methods.password && !methods.passkey) return sendCode(email, ticket);
		return { step: 'methods' as const, email, ticket, methods };
	},

	send: async ({ request }) => {
		const form = await parseForm(request, sendCodeForm);
		if (!form.success || !checkTicket(form.data.email, form.data.ticket)) return startOver(form.raw('email'));
		const { email, ticket } = form.data;
		if (!isAllowed(email)) return notAllowed(email);
		return sendCode(email, ticket);
	},

	verify: async ({ request, cookies }) => {
		const form = await parseForm(request, verifyCodeForm);
		const wrong = () =>
			fail(400, {
				step: 'code' as const,
				email: form.raw('email'),
				ticket: form.raw('ticket'),
				error: 'El código no es correcto o ha caducado.'
			});
		if (!form.success || !isAllowed(form.data.email)) return wrong();
		const { email, code: otp } = form.data;
		try {
			// Creates the user on their first login. The session cookie is set through sveltekitCookies.
			await auth.api.signInEmailOTP({ body: { email, otp }, headers: request.headers });
		} catch (error) {
			if (error instanceof APIError) return wrong();
			throw error;
		}
		remember(cookies, 'code');
		redirect(303, '/');
	},

	password: async ({ request, cookies }) => {
		const form = await parseForm(request, passwordSignInForm);
		const email = form.success ? form.data.email : form.raw('email').trim().toLowerCase();
		const ticket = form.raw('ticket');
		if (!checkTicket(email, ticket)) return startOver(email);
		if (!isAllowed(email)) return notAllowed(email);

		const methods = await loginMethods(email);
		const again = (status: number, error: string) =>
			fail(status, { step: 'methods' as const, email, ticket, methods, error });
		if (!form.success) return again(400, form.message);
		const locked = passwordLocked(email);
		if (locked) return again(429, `Demasiados intentos. Espera ${locked} min o entra con un código por correo.`);
		try {
			await auth.api.signInEmail({ body: { email, password: form.data.password }, headers: request.headers });
		} catch (error) {
			if (!(error instanceof APIError)) throw error;
			recordPasswordFailure(email);
			return again(400, 'La contraseña no es correcta.');
		}
		clearPasswordFailures(email);
		remember(cookies, 'password');
		redirect(303, '/');
	},

	logout: async ({ request }) => {
		await auth.api.signOut({ headers: request.headers }).catch(() => {});
		redirect(303, '/entrar');
	}
};
