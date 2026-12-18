// Cap (https://capjs.js.org), the self-hosted proof-of-work captcha on the login form. The browser
// talks to it through /cap/ (src/routes/cap), and tokens are verified here, server to server.
import { CAP_SECRET, CAP_SITE_KEY, CAP_URL } from '$app/env/private';

/** Cap's settings, or null when the captcha is off (any of them missing, as in local dev). */
export const captcha = CAP_URL && CAP_SITE_KEY && CAP_SECRET ? { url: CAP_URL, siteKey: CAP_SITE_KEY, secret: CAP_SECRET } : null;

/** Whether this widget token is valid. Each token works once. Always true when the captcha is off. */
export async function verifyCaptcha(token: string | undefined) {
	if (!captcha) return true;
	if (!token) return false;
	try {
		const response = await fetch(`${captcha.url}/${captcha.siteKey}/siteverify`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ secret: captcha.secret, response: token }),
			signal: AbortSignal.timeout(5000)
		});
		const { success } = (await response.json()) as { success?: boolean };
		return success === true;
	} catch (error) {
		// Fails closed: with Cap down, email logins wait, but passkeys still work.
		console.error('[captcha] no se pudo verificar', error);
		return false;
	}
}
