// Who may log in. Plain module, so env.ts can use it without loading Better Auth.

export type AllowList = { domains: string[]; emails: string[] };

/** Splits a comma-separated setting into lowercase entries. */
export const list = (value: string | undefined) =>
	(value ?? '')
		.split(',')
		.map((item) => item.trim().toLowerCase())
		.filter(Boolean);

export const isAllowed = (allow: AllowList, email: string) =>
	allow.emails.includes(email.toLowerCase()) || allow.domains.includes(email.toLowerCase().split('@')[1]);
