/**
 * Data sent by the server in window.feednetic_admin.limits. Free has no plan
 * limits (WordPress.org Guideline 5); only the Pro link is sent.
 */
import { links } from './links';

export interface Limits {
	proUrl: string;
}

export function limits(): Limits {
	const raw = window.feednetic_admin?.limits;
	return {
		proUrl: raw?.proUrl ?? links().pro,
	};
}
