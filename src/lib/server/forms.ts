// Zod schemas for the form actions in /entrar, /cuenta and /enlaces. Messages are user-facing, in Spanish.
import { z } from 'zod';
import { LOGIN_METHODS } from '#lib/login-method.ts';
import { MIN_PASSWORD_LENGTH } from './create-auth.ts';

const email = z
	.string({ error: 'Escribe tu correo.' })
	.trim()
	.toLowerCase()
	.pipe(z.email({ error: 'Escribe un correo válido.' }));

// The widget's hidden field. Checked against Cap in the action, not here.
const captchaToken = z.string().optional();
// Proof that this email passed the captcha (src/lib/server/ticket.ts).
const ticket = z.string().min(1);

export const continueForm = z.object({ email, 'cap-token': captchaToken });

export const sendCodeForm = z.object({ email, ticket });

export const verifyCodeForm = z.object({
	email,
	ticket: z.string().optional(),
	// Pasted codes may come with spaces or dashes.
	code: z
		.string()
		.transform((value) => value.replace(/\D/g, ''))
		.pipe(z.string().length(6))
});

export const passwordSignInForm = z.object({
	email,
	ticket,
	password: z.string().min(1, { error: 'Escribe tu contraseña.' })
});

export const setPasswordForm = z
	.object({
		password: z.string().min(MIN_PASSWORD_LENGTH, { error: `Usa al menos ${MIN_PASSWORD_LENGTH} caracteres.` }),
		confirm: z.string()
	})
	.refine((form) => form.password === form.confirm, { error: 'Las contraseñas no coinciden.', path: ['confirm'] });

export const deletePasskeyForm = z.object({ id: z.string().min(1) });

export const createLinkForm = z.object({
	name: z
		.string()
		.trim()
		.min(1, { error: 'Ponle un nombre, como «VLC del portátil».' })
		.max(60, { error: 'Usa un nombre más corto.' })
});

export const deleteLinkForm = z.object({ id: z.string().min(1) });

/** The login method in the remembered cookie, or the email code when it's missing or unknown. */
export const loginMethod = z.enum(LOGIN_METHODS).catch('code');

/** Validates submitted form fields against a schema. Repeated fields keep their first value. */
export async function parseForm<T extends z.ZodType>(request: Request, schema: T) {
	const data = await request.formData();
	const fields = Object.fromEntries([...data.keys()].map((key) => [key, data.get(key)]));
	const result = schema.safeParse(fields);
	return {
		...result,
		/** The submitted value of a field, to fill the form again after an error. */
		raw: (key: string) => String(fields[key] ?? ''),
		/** The first error message, for the single alert these pages show. */
		message: result.success ? '' : result.error.issues[0].message
	};
}
