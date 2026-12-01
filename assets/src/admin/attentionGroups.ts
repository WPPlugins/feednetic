/**
 * Groups dashboard alerts of the same type into one row, ordered by severity.
 *
 * Pure (no React) so it is unit-tested on its own.
 */
import type { AttentionItem, AttentionSeverity, AttentionType } from './types';

export interface AttentionGroup {
	type: AttentionType;
	severity: AttentionSeverity;
	items: AttentionItem[];
	/** True when every item in the group can be dismissed (info). */
	dismissible: boolean;
}

/** Group order: errors, then warnings, then info. */
const TYPE_ORDER: AttentionType[] = [
	'source_expired',
	'source_sync_issue',
	'token_expiring',
	'media_failed',
	'feed_not_placed',
	'feed_empty',
];

const SEVERITY_RANK: Record< AttentionSeverity, number > = {
	error: 0,
	warning: 1,
	info: 2,
};

/** Rows shown before "Show N more" (both panel rows and items in a group). */
export const ATTENTION_VISIBLE = 3;

export function groupAttention( items: AttentionItem[] ): AttentionGroup[] {
	const byType = new Map< AttentionType, AttentionGroup >();
	for ( const item of items ) {
		const group = byType.get( item.type );
		if ( group ) {
			group.items.push( item );
			group.dismissible = group.dismissible && item.dismissible;
			continue;
		}
		byType.set( item.type, {
			type: item.type,
			severity: item.severity,
			items: [ item ],
			dismissible: item.dismissible,
		} );
	}

	return [ ...byType.values() ].sort( ( a, b ) => {
		const bySeverity =
			SEVERITY_RANK[ a.severity ] - SEVERITY_RANK[ b.severity ];
		if ( bySeverity !== 0 ) {
			return bySeverity;
		}
		return TYPE_ORDER.indexOf( a.type ) - TYPE_ORDER.indexOf( b.type );
	} );
}

/**
 * The most severe level among the groups (drives the panel's accent).
 *
 * @param groups Groups as returned by groupAttention (sorted).
 */
export function topSeverity(
	groups: AttentionGroup[]
): AttentionSeverity | null {
	return groups.length > 0 ? groups[ 0 ].severity : null;
}
