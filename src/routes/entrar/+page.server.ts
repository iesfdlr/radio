import { fail, redirect, type Cookies } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import {
	auth,
	claimSend,
	clearPasswordFailures,
	isAllowed,
	passwordLocked,
	recordPasswordFailure,
	releaseSend
} from '#lib/server/auth.ts';
import { METHOD_COOKIE, METHOD_COOKIE_MAX_AGE, type LoginMethod } from '#lib/login-method.ts';
import { loginMethod, parseForm, passwordSignInForm, sendCodeForm, verifyCodeForm } from '#lib/server/forms.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies }) => {
	if (locals.email) redirect(303, '/');
	return { method: loginMethod.parse(cookies.get(METHOD_COOKIE)) };
};

const remember = (cookies: Cookies, method: LoginMethod) =>
	cookies.set(METHOD_COOKIE, method, { path: '/', maxAge: METHOD_COOKIE_MAX_AGE, httpOnly: false });

export const actions: Actions = {
	send: async ({ request }) => {
		const form = await parseForm(request, sendCodeForm);
		if (!form.success) return fail(400, { step: 'email', email: form.raw('email'), error: form.message });
		const { email } = form.data;
		if (!isAllowed(email)) {
			return fail(403, { step: 'email', email, error: 'Este correo no tiene acceso. Usa tu correo del instituto.' });
		}

		const wait = claimSend(email);
		if (wait) return { step: 'code', email, notice: `Ya te enviamos un código. Puedes pedir otro en ${wait} s.` };
		try {
			await auth.api.sendVerificationOTP({ body: { email, type: 'sign-in' } });
		} catch (error) {
			releaseSend(email);
			console.error('[login] no se pudo enviar el correo', error);
			return fail(500, { step: 'email', email, error: 'No pudimos enviar el correo. Inténtalo más tarde.' });
		}
		return { step: 'code', email };
	},

	verify: async ({ request, cookies }) => {
		const form = await parseForm(request, verifyCodeForm);
		const wrong = () => fail(400, { step: 'code', email: form.raw('email'), error: 'El código no es correcto o ha caducado.' });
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
		if (!form.success) return fail(400, { step: 'password', email: form.raw('email'), error: form.message });
		const { email, password } = form.data;
		// One message for every failure, so it doesn't reveal which addresses have a password.
		const wrong = () => fail(400, { step: 'password', email, error: 'El correo o la contraseña no son correctos.' });
		if (!isAllowed(email)) return wrong();
		const locked = passwordLocked(email);
		if (locked) {
			return fail(429, {
				step: 'password',
				email,
				error: `Demasiados intentos. Espera ${locked} min o entra con un código por correo.`
			});
		}
		try {
			await auth.api.signInEmail({ body: { email, password }, headers: request.headers });
		} catch (error) {
			if (!(error instanceof APIError)) throw error;
			recordPasswordFailure(email);
			return wrong();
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
