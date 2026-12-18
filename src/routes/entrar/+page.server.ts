import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { auth, claimSend, isAllowed, normalizeEmail, releaseSend } from '#lib/server/auth.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.email) redirect(303, '/');
};

export const actions: Actions = {
	send: async ({ request }) => {
		const data = await request.formData();
		const email = normalizeEmail(data.get('email'));
		if (!email) return fail(400, { step: 'email', email: String(data.get('email') ?? ''), error: 'Escribe un correo válido.' });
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

	verify: async ({ request }) => {
		const data = await request.formData();
		const email = normalizeEmail(data.get('email'));
		const otp = String(data.get('code') ?? '').replace(/\D/g, '');
		const wrong = () => fail(400, { step: 'code', email: email ?? '', error: 'El código no es correcto o ha caducado.' });
		if (!email || !isAllowed(email)) return wrong();
		try {
			// Creates the user on their first login. The session cookie is set through sveltekitCookies.
			await auth.api.signInEmailOTP({ body: { email, otp }, headers: request.headers });
		} catch (error) {
			if (error instanceof APIError) return wrong();
			throw error;
		}
		redirect(303, '/');
	},

	logout: async ({ request }) => {
		await auth.api.signOut({ headers: request.headers }).catch(() => {});
		redirect(303, '/entrar');
	}
};
