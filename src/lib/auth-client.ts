// Browser client for the Better Auth endpoints that need WebAuthn in the page: passkey sign-in and
// registration. Everything else goes through form actions that call auth.api on the server.
// Import it with `await import()` from event handlers, so it never runs during server rendering.
import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/client';

export const authClient = createAuthClient({
	baseURL: `${location.origin}/entrar/auth`,
	plugins: [passkeyClient()]
});

/** Whether the error comes from the user closing the browser's passkey prompt. */
export const cancelled = (error: { code?: string; message?: string } | null | undefined) =>
	!!error && /cancel|abort|not ?allowed/i.test(`${error.code ?? ''} ${error.message ?? ''}`);
