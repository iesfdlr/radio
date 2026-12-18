// The login methods /entrar offers. The last one used is kept in a cookie, so the page opens on it.

export const LOGIN_METHODS = ['code', 'password', 'passkey'] as const;
export type LoginMethod = (typeof LOGIN_METHODS)[number];
export const METHOD_COOKIE = 'radio_login_method';
export const METHOD_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Remembers the method from the browser (passkey sign-in doesn't go through a form action). */
export function rememberMethod(method: LoginMethod) {
	document.cookie = `${METHOD_COOKIE}=${method}; path=/; max-age=${METHOD_COOKIE_MAX_AGE}; samesite=lax`;
}
