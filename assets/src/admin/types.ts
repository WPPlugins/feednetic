// TypeScript types for Feednetic admin REST API responses.

export interface Source {
	id: number;
	network: string;
	platform: string;
	external_id: string;
	name: string;
	username: string;
	biography: string | null;
	profile_url: string | null;
	avatar_url: string | null;
	auth_type: 'relay';
	status: 'active' | 'expired' | 'error';
	ui_status: 'active' | 'retrying' | 'sync_issue' | 'expired';
	next_fetch_at: number | null;
	/** Next run of the account's recurring sync job (Unix seconds), or null. */
	next_sync_at?: number | null;
	last_error: string | null;
	last_fetched_at: string | null;
	profile_fetched_at: string | null;
	followers_count: number | null;
	followers_delta_7d: number | null;
	media_count: number | null;
	posts_count: number;
	feeds: Array< { id: number; name: string } >;
	can_biography: boolean;
	created_at: string;
	updated_at: string;
}

export interface FeedSourceRow {
	feed_id: number;
	source_id: number;
	stream: string;
	position: number;
	network: string;
	name: string;
	username: string;
	status: string;
}

export interface FeedSettings {
	layout: 'grid' | 'carousel';
	count: number;
	columns_desktop: number;
	columns_tablet: number;
	columns_mobile: number;
	lightbox: boolean;
	header_enabled: boolean;
	header_show_followers: boolean;
	header_show_bio: boolean;
	buttons_follow: boolean;
	buttons_load_more: boolean;
	load_more: boolean;
	style_gap: number;
	style_radius: number;
	/** Style tab template id the visual values came from ('' = none chosen). */
	style_template?: string;
	hide_fb_page_updates: boolean;
	include_text_posts: boolean;
}

export interface Feed {
	id: number;
	name: string;
	status: 'publish' | 'draft';
	settings: Partial< FeedSettings >;
	source_count: number;
	networks: string[];
	preview_thumbs: string[];
	in_templates: boolean;
	placements: Array< { post_id: number; title: string; url: string } >;
	/** The feed's one account (first feed_sources row), or null. */
	source_id: number | null;
	source: FeedSourceRow | null;
	created_at: string;
	updated_at: string;
}

export interface Post {
	id: number;
	network: string;
	external_id: string;
	type: string;
	published_at: string;
	updated_at: string;
}

/** A post as listed on the Posts moderation screen (GET /sources/{id}/posts). */
export interface ModerationPost {
	id: number;
	network: string;
	external_id: string;
	type: string;
	published_at: string;
	text: string | null;
	thumbnail: string | null;
	media_count: number;
	media_status: 'none' | 'pending' | 'done' | 'failed';
	link_url: string | null;
	link_title: string | null;
	likes: number | null;
	comments: number | null;
	/** Fields added by add-ons through feednetic/rest/source_post_item. */
	[ key: string ]: unknown;
}

export interface SourcePostsResponse {
	posts: ModerationPost[];
	total: number;
	page: number;
	per_page: number;
}

export interface FacebookPage {
	id: string;
	network: string;
	name: string;
	username: string;
	avatar_url: string | null;
}

export interface PagesListResponse {
	pages_token: string;
	pages: FacebookPage[];
}

// ── Dashboard ────────────────────────────────────────────────────────────────

export interface Placement {
	post_id: number;
	title: string;
	url: string;
}

export type AttentionSeverity = 'error' | 'warning' | 'info';

interface AttentionBase {
	/** Stable id, e.g. "feed_not_placed:12". */
	key: string;
	severity: AttentionSeverity;
	/** Only info alerts can be dismissed. */
	dismissible: boolean;
}

export type AttentionItem = AttentionBase &
	(
		| {
				type: 'source_expired' | 'source_sync_issue';
				source_id: number;
				name: string;
				network: string;
		  }
		| {
				type: 'token_expiring';
				source_id: number;
				name: string;
				network: string;
				days_left: number;
		  }
		| { type: 'media_failed'; count: number }
		| {
				type: 'feed_not_placed' | 'feed_empty';
				feed_id: number;
				name: string;
		  }
	);

export type AttentionType = AttentionItem[ 'type' ];

export interface DashboardOnboarding {
	dismissed: boolean;
	has_source: boolean;
	source_name: string | null;
	has_feed: boolean;
	has_placement: boolean;
	complete: boolean;
	show_guide: boolean;
	show_all_set: boolean;
}

export interface DashboardFeed {
	id: number;
	name: string;
	status: 'publish' | 'draft';
	in_templates: boolean;
	placements: Placement[];
	preview_thumbs: string[];
	updated_at: string;
	source_count: number;
	layout: string;
}

export interface DashboardAccount {
	id: number;
	network: string;
	/** network without the dev-only fake_ prefix: instagram | facebook */
	platform: string;
	name: string;
	username: string;
	avatar_url: string | null;
	followers_count: number | null;
	followers_delta_7d: number | null;
	ui_status: Source[ 'ui_status' ];
	/** Unix seconds of the scheduled retry while ui_status is "retrying". */
	next_fetch_at: number | null;
	last_fetched_at: string | null;
	days_until_expiry: number | null;
}

export interface DashboardTopPost {
	id: number;
	network: string;
	type: string;
	permalink: string;
	published_at: string;
	caption: string | null;
	thumbnail: string | null;
	likes: number | null;
	comments: number | null;
}

export interface DashboardSync {
	last_sync_at: string | null;
	next_sync_at: string | null;
	posts_total: number;
	media_bytes: number;
}

// ── Plugin Settings ──────────────────────────────────────────────────────────

export interface PluginSettings {
	fetch_interval: number;
	max_posts: number;
	delete_on_uninstall: boolean;
	[ key: string ]: unknown;
}

export interface Dashboard {
	onboarding: DashboardOnboarding;
	attention: AttentionItem[];
	/** At most 5: feeds with an alert first, then most recently updated. */
	feeds: DashboardFeed[];
	feeds_total: number;
	/** At most 5: Disconnected, Sync issue, Retrying, then Active; most recently synced first. */
	accounts: DashboardAccount[];
	accounts_total: number;
	top_posts: DashboardTopPost[];
	sync: DashboardSync;
}

declare global {
	interface Window {
		feednetic_admin: {
			restUrl: string;
			nonce: string;
			frontendCssUrl: string;
			frontendJsUrl?: string;
			adminUrl: string;
			avatarUrl?: string;
			version?: string;
			isDev?: boolean;
			/** Allowed sync intervals in seconds (the same for everyone). */
			fetchIntervals?: number[];
			/** False when an add-on hides the "Feednetic Pro" card (feednetic/admin/show_pro_card). */
			showProCard?: boolean | string;
			/** External links (Feednetic\\Links::forScript()). */
			links?: {
				pro: string;
				docs: string;
				setupGuide: string;
				privacy: string;
				terms: string;
			};
			/** Plan limits (Feednetic\\Limits::forScript()). */
			limits?: {
				proUrl: string;
			};
		};
	}
}
