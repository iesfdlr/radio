import { createElement } from 'react';
import { render } from 'react-email';
import LoginCode, { type LoginCodeProps } from './login-code.tsx';

/** The login email as HTML, plus a plain-text version for clients and readers that want one. */
export async function renderLoginCode(props: LoginCodeProps) {
	const email = createElement(LoginCode, props);
	const [html, text] = await Promise.all([render(email), render(email, { plainText: true })]);
	return { html, text };
}
