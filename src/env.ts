import { building } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';
import { list } from './lib/server/allow.ts';

export const variables = defineEnvVars({
	SESSION_SECRET: {
		description: 'Random string Better Auth signs login cookies with. Changing it logs everyone out.',
		schema: (value) => {
			if (building) return '';
			if (!value || value.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
			return value;
		}
	},
	ORIGIN: {
		description: 'Public origin of the site, such as "https://fdlr.srizan.dev".',
		schema: (value) => value?.replace(/\/$/, '') || undefined
	},
	DATABASE_PATH: {
		description: 'SQLite file that holds users, sessions and pending login codes.',
		schema: (value) => value || 'data/radio.sqlite'
	},
	ALLOWED_EMAIL_DOMAINS: {
		description: 'Comma-separated email domains that may log in, such as "g.educaand.es".',
		schema: list
	},
	ALLOWED_EMAILS: {
		description: 'Comma-separated extra addresses that may log in, whatever their domain.',
		schema: list
	},
	RESEND_API_KEY: {
		description: 'Resend API key (re_...). Without it, login codes are printed to the server log.',
		schema: (value) => value || undefined
	},
	MAIL_FROM: {
		description: 'Sender of login emails, on a domain verified in Resend.',
		schema: (value) => value || 'Radio FDLR <radio@srizan.dev>'
	},
	CAP_URL: {
		description: 'Cap captcha server as seen from this server (cap/docker-compose.yml). The captcha is off without it.',
		schema: (value) => value?.replace(/\/$/, '') || undefined
	},
	CAP_SITE_KEY: {
		description: "Cap site key. Public: the login page's widget uses it.",
		schema: (value) => value || undefined
	},
	CAP_SECRET: {
		description: 'Secret of the Cap site key, used to verify captcha tokens.',
		schema: (value) => value || undefined
	},
	AZURACAST_URL: {
		description: 'AzuraCast base URL as seen from this server.',
		schema: (value) => (value || 'http://127.0.0.1').replace(/\/$/, '')
	},
	AZURACAST_API_KEY: {
		description:
			"AzuraCast API key that can read the station's media. Lets live DJs' songs show their cover from the library; without it they show AzuraCast's placeholder.",
		schema: (value) => value || undefined
	},
	STATION: {
		description: 'AzuraCast station shortcode.',
		schema: (value) => value || 'radio_ies_fernando_de_los_ríos'
	},
	STREAM_URL: {
		description: 'Icecast mount to relay to logged-in listeners.',
		schema: (value) => value || 'http://127.0.0.1:8000/radio.mp3'
	}
});
