import { fail, redirect } from '@sveltejs/kit';
import {
	checkCode,
	CODE_COOKIE,
	CODE_TTL_S,
	createSession,
	isAllowed,
	normalizeEmail,
	sendCode,
	SESSION_COOKIE,
	SESSION_DAYS
} from '#lib/server/auth.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.email) redirect(303, '/');
};

export const actions: Actions = {
	send: async ({ request, cookies }) => {
		const data = await request.formData();
		const email = normalizeEmail(data.get('email'));
		if (!email) return fail(400, { step: 'email', email: String(data.get('email') ?? ''), error: 'Escribe un correo válido.' });
		if (!isAllowed(email)) {
			return fail(403, { step: 'email', email, error: 'Este correo no tiene acceso. Usa tu correo del instituto.' });
		}

		try {
			const sent = await sendCode(email);
			if ('wait' in sent) {
				return { step: 'code', email, notice: `Ya te enviamos un código. Puedes pedir otro en ${sent.wait} s.` };
			}
			cookies.set(CODE_COOKIE, sent.token, { path: '/entrar', httpOnly: true, sameSite: 'lax', maxAge: CODE_TTL_S });
		} catch (error) {
			console.error('[login] no se pudo enviar el correo', error);
			return fail(500, { step: 'email', email, error: 'No pudimos enviar el correo. Inténtalo más tarde.' });
		}
		return { step: 'code', email };
	},

	verify: async ({ request, cookies }) => {
		const data = await request.formData();
		const email = normalizeEmail(data.get('email'));
		const code = String(data.get('code') ?? '');
		if (!email || !checkCode(email, code, cookies.get(CODE_COOKIE))) {
			return fail(400, { step: 'code', email: email ?? '', error: 'El código no es correcto o ha caducado.' });
		}

		cookies.delete(CODE_COOKIE, { path: '/entrar' });
		cookies.set(SESSION_COOKIE, createSession(email), {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			maxAge: SESSION_DAYS * 24 * 60 * 60
		});
		redirect(303, '/');
	},

	logout: ({ cookies }) => {
		cookies.delete(SESSION_COOKIE, { path: '/' });
		redirect(303, '/entrar');
	}
};
