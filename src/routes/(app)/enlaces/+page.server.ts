import { fail } from '@sveltejs/kit';
import { auth } from '#lib/server/auth.ts';
import { createLinkForm, deleteLinkForm, parseForm } from '#lib/server/forms.ts';
import { createLink, deleteLink, listLinks, MAX_LINKS } from '#lib/server/listeners.ts';
import type { Actions, PageServerLoad } from './$types';

const userId = async (headers: Headers) => (await auth.api.getSession({ headers }))?.user.id ?? null;

export const load: PageServerLoad = async ({ request }) => {
	const id = await userId(request.headers);
	return { links: id ? listLinks(id) : [], max: MAX_LINKS };
};

export const actions: Actions = {
	create: async ({ request, url }) => {
		const form = await parseForm(request, createLinkForm);
		if (!form.success) return fail(400, { error: form.message, name: form.raw('name') });
		const id = await userId(request.headers);
		if (!id) return fail(401, { error: 'Tu sesión ha caducado. Vuelve a entrar.' });
		const token = createLink(id, form.data.name);
		if (!token) return fail(400, { error: `Ya tienes ${MAX_LINKS} enlaces. Borra uno que no uses.` });
		// Shown once: only its hash is kept.
		return { created: { name: form.data.name, url: `${url.origin}/stream/${token}.mp3` } };
	},

	delete: async ({ request }) => {
		const form = await parseForm(request, deleteLinkForm);
		const id = await userId(request.headers);
		if (!form.success || !id || !deleteLink(id, form.data.id)) return fail(400, { error: 'No pudimos borrar ese enlace.' });
		return { notice: 'Enlace borrado. Deja de sonar en menos de un minuto.' };
	}
};
