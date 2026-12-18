import { building } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';
import { list } from './lib/server/session.js';


export const variables = defineEnvVars({
	SESSION_SECRET: {
		description: 'Random string used to sign login cookies. Changing it logs everyone out.',
		schema: (value) => {
			if (building) return '';
			if (!value || value.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
			return value;
		}
	},
	ALLOWED_EMAIL_DOMAINS: {
		description: 'Comma-separated email domains that may log in, such as "g.educaand.es".',
		schema: list
	},
	ALLOWED_EMAILS: {
		description: 'Comma-separated extra addresses that may log in, whatever their domain.',
		schema: list
	},
	SMTP_URL: {
		description:
			'SMTP connection URL, such as smtps://user:pass@smtp.example.com:465. Without it, login codes are printed to the server log.',
		schema: (value) => value || undefined
	},
	MAIL_FROM: {
		description: 'Sender of login emails.',
		schema: (value) => value || 'Radio FDLR <radio@srizan.dev>'
	},
	AZURACAST_URL: {
		description: 'AzuraCast base URL as seen from this server.',
		schema: (value) => (value || 'http://127.0.0.1').replace(/\/$/, '')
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
