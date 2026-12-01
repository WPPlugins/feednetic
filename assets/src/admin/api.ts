// REST API client — adds nonce header to every request.

import type {
	Source,
	Feed,
	FeedSettings,
	PagesListResponse,
	Dashboard,
	SourcePostsResponse,
	PluginSettings,
} from './types';

function base(): string {
	return window.feednetic_admin.restUrl.replace( /\/$/, '' );
}

function nonce(): string {
	return window.feednetic_admin.nonce;
}

async function request< T >(
	method: string,
	path: string,
	body?: unknown
): Promise< T > {
	const headers: Record< string, string > = {
		'X-WP-Nonce': nonce(),
		'Content-Type': 'application/json',
	};

	const res = await fetch( `${ base() }${ path }`, {
		method,
		headers,
		body: body !== undefined ? JSON.stringify( body ) : undefined,
	} );

	if ( ! res.ok ) {
		const err = await res
			.json()
			.catch( () => ( { message: res.statusText } ) );
		throw new Error(
			( err as { message?: string } ).message ?? `HTTP ${ res.status }`
		);
	}

	// 204 No Content — return empty object.
	if ( res.status === 204 ) {
		return {} as T;
	}
	return res.json() as Promise< T >;
}

// ── Sources ───────────────────────────────────────────────────────────────────

export const getSources = () => request< Source[] >( 'GET', '/sources' );

export const deleteSource = ( id: number ) =>
	request< { deleted: boolean; id: number } >( 'DELETE', `/sources/${ id }` );

export const refreshSource = ( id: number ) =>
	request< { scheduled: boolean; id: number } >(
		'POST',
		`/sources/${ id }/refresh`
	);

// ── Connect ───────────────────────────────────────────────────────────────────

export const startConnect = ( network: string ) =>
	request< { connect_url: string } >( 'POST', `/connect/${ network }` );

export const listFacebookPages = ( pagesToken: string ) =>
	request< PagesListResponse >(
		'GET',
		`/connect/facebook/pages?pages_token=${ encodeURIComponent(
			pagesToken
		) }`
	);

export const claimFacebookPages = ( pagesToken: string, pageIds: string[] ) =>
	request< Source[] >( 'POST', '/connect/facebook/pages', {
		pages_token: pagesToken,
		page_ids: pageIds,
	} );

// ── Feeds ─────────────────────────────────────────────────────────────────────

export const getFeeds = () => request< Feed[] >( 'GET', '/feeds' );

export type FeedStatusFilter = 'all' | 'publish' | 'draft';

export interface FeedsPageResult {
	items: Feed[];
	/** Feeds matching the search and status filter. */
	total: number;
	totalPages: number;
	/** Feeds per status, search not applied (filter tab counts). */
	counts: Record< FeedStatusFilter, number >;
}

/**
 * One page of feeds (newest updated first), optionally filtered by name.
 * @param page
 * @param perPage
 * @param search
 * @param status
 */
export async function getFeedsPage(
	page: number,
	perPage: number,
	search: string,
	status: FeedStatusFilter = 'all'
): Promise< FeedsPageResult > {
	const query = new URLSearchParams( {
		page: String( page ),
		per_page: String( perPage ),
	} );
	if ( search.trim() !== '' ) {
		query.set( 'search', search.trim() );
	}
	if ( status !== 'all' ) {
		query.set( 'status', status );
	}
	const res = await fetch( `${ base() }/feeds?${ query.toString() }`, {
		headers: { 'X-WP-Nonce': nonce() },
	} );
	if ( ! res.ok ) {
		const err = await res
			.json()
			.catch( () => ( { message: res.statusText } ) );
		throw new Error(
			( err as { message?: string } ).message ?? `HTTP ${ res.status }`
		);
	}
	const total = Number( res.headers.get( 'X-WP-Total' ) ?? 0 );
	const count = ( name: string, fallback: number ) => {
		const v = res.headers.get( `X-Feednetic-Count-${ name }` );
		return v === null ? fallback : Number( v );
	};
	return {
		items: ( await res.json() ) as Feed[],
		total,
		totalPages: Math.max(
			1,
			Number( res.headers.get( 'X-WP-TotalPages' ) ?? 1 )
		),
		// Older servers send no counts: fall back to the filtered total.
		counts: {
			all: count( 'All', total ),
			publish: count( 'Publish', 0 ),
			draft: count( 'Draft', 0 ),
		},
	};
}

export const getFeed = ( id: number ) =>
	request< Feed >( 'GET', `/feeds/${ id }` );

export const createFeed = ( data: {
	name: string;
	status: string;
	settings: Partial< FeedSettings >;
	/** The feed's one account (0 = none yet). */
	source_id: number;
} ) => request< Feed >( 'POST', '/feeds', data );

export const updateFeed = (
	id: number,
	data: {
		name: string;
		status: string;
		settings: Partial< FeedSettings >;
		/** The feed's one account (0 = unchanged). */
		source_id: number;
	}
) => request< Feed >( 'PUT', `/feeds/${ id }`, data );

export const deleteFeed = ( id: number ) =>
	request< { deleted: boolean; id: number } >( 'DELETE', `/feeds/${ id }` );

export const duplicateFeed = ( id: number ) =>
	request< Feed >( 'POST', `/feeds/${ id }/duplicate` );

export const publishFeed = ( id: number ) =>
	request< Feed >( 'POST', `/feeds/${ id }/publish` );

// ── Preview ───────────────────────────────────────────────────────────────────

export const getPreview = ( params: {
	settings: Partial< FeedSettings >;
	source_id: number;
	feed_id?: number;
} ) => request< { html: string } >( 'POST', '/preview', params );

// ── Posts ─────────────────────────────────────────────────────────────────────

export const getSourcePosts = (
	sourceId: number,
	page: number,
	perPage = 24,
	/** Extra query params from registered posts filters. */
	extra: Record< string, string > = {}
) => {
	const qs = new URLSearchParams( {
		...extra,
		page: String( page ),
		per_page: String( perPage ),
	} );
	return request< SourcePostsResponse >(
		'GET',
		`/sources/${ sourceId }/posts?${ qs.toString() }`
	);
};

// ── Dashboard ─────────────────────────────────────────────────────────────────

export const getDashboard = () => request< Dashboard >( 'GET', '/dashboard' );

export const dismissAlerts = ( keys: string[] ) =>
	request< { dismissed: string[] } >( 'POST', '/dashboard/alerts/dismiss', {
		keys,
	} );

export const dismissOnboarding = () =>
	request< { dismissed: boolean } >( 'POST', '/onboarding/dismiss' );

export const acknowledgeOnboardingComplete = () =>
	request< { acknowledged: boolean } >( 'POST', '/onboarding/ack-complete' );

export const retryFailedMedia = () =>
	request< { reset: number; enqueued: number } >(
		'POST',
		'/media/retry-failed'
	);

export const redownloadAllMedia = () =>
	request< { reset: number; enqueued: number } >(
		'POST',
		'/media/redownload-all'
	);

// ── Plugin Settings ───────────────────────────────────────────────────────────

export const getSettings = () =>
	request< PluginSettings >( 'GET', '/settings' );

export const updateSettings = ( data: Partial< PluginSettings > ) =>
	request< PluginSettings >( 'PUT', '/settings', data );
