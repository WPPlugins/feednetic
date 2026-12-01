/**
 * External links, sent by the server as window.feednetic_admin.links
 * (Feednetic\Links::forScript() — the only place URLs are defined).
 */
export interface Links {
	pro: string;
	docs: string;
	setupGuide: string;
	privacy: string;
	terms: string;
}

export function links(): Links {
	const raw = window.feednetic_admin?.links;
	return {
		pro: raw?.pro ?? '',
		docs: raw?.docs ?? '',
		setupGuide: raw?.setupGuide ?? '',
		privacy: raw?.privacy ?? '',
		terms: raw?.terms ?? '',
	};
}
