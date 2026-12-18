import { fail } from '@sveltejs/kit';
import { auth } from '#lib/server/auth.ts';
import { deletePasskeyForm, parseForm, setPasswordForm } from '#lib/server/forms.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, request }) => {
	const { headers } = request;
	const [accounts, passkeys] = await Promise.all([
		auth.api.listUserAccounts({ headers }),
		auth.api.listPasskeys({ headers })
	]);
	return {
		email: locals.email!,
		hasPassword: accounts.some((account) => account.providerId === 'credential'),
		passkeys: passkeys.map(({ id, name, createdAt }) => ({ id, name: name || 'Passkey', createdAt: new Date(createdAt) }))
	};
};

export const actions: Actions = {
	// A session is all it takes to replace the password, without the current one: anyone with this
	// session could get a new one with an email code anyway. That also covers forgotten passwords.
	password: async ({ request }) => {
		const form = await parseForm(request, setPasswordForm);
		if (!form.success) return fail(400, { section: 'password', error: form.message });
		const { password } = form.data;

		const session = await auth.api.getSession({ headers: request.headers });
		if (!session) return fail(401, { section: 'password', error: 'Tu sesión ha caducado. Vuelve a entrar.' });
		const context = await auth.$context;
		const credential = await context.internalAdapter.findCredentialAccount(session.user.id);
		if (credential) {
			await context.internalAdapter.updatePassword(session.user.id, await context.password.hash(password));
		} else {
			await auth.api.setPassword({ body: { newPassword: password }, headers: request.headers });
		}
		return { section: 'password', notice: credential ? 'Contraseña cambiada.' : 'Contraseña creada.' };
	},

	deletePasskey: async ({ request }) => {
		const form = await parseForm(request, deletePasskeyForm);
		try {
			if (!form.success) throw form.error;
			await auth.api.deletePasskey({ body: form.data, headers: request.headers });
		} catch {
			return fail(400, { section: 'passkeys', error: 'No pudimos quitar esa passkey.' });
		}
		return { section: 'passkeys', notice: 'Passkey quitada.' };
	}
};
