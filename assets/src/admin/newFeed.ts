import type { FeedSettings, Source } from './types';

export const DEFAULT_FEED_SETTINGS: Partial< FeedSettings > = {
	layout: 'grid',
	count: 12,
	columns_desktop: 3,
	columns_tablet: 2,
	columns_mobile: 1,
	load_more: true,
};

/**
 * Payload for a new draft feed; pre-selects the account when there is exactly one.
 * @param sources
 */
export function blankFeedPayload( sources: Source[] ) {
	return {
		// Empty: the server names it "<account> feed", or "Feed #<id>" with no account.
		name: '',
		status: 'draft',
		settings: DEFAULT_FEED_SETTINGS,
		source_id: sources.length === 1 ? sources[ 0 ].id : 0,
	};
}
