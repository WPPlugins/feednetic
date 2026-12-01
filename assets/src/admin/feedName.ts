import { __ } from '@wordpress/i18n';

/**
 * Whether a feed has no usable name (empty or only whitespace). New feeds and
 * saves always store a name (FeedsController::defaultName()); older feeds may
 * still have an empty one.
 * @param name
 */
export function isUntitledFeed( name: string | null | undefined ): boolean {
	return ( name ?? '' ).trim() === '';
}

/**
 * The name to show for a feed everywhere (feeds list, dashboard, editor,
 * block and Elementor pickers, toasts, export file): its name, or
 * "Untitled feed" when it has none. Show an untitled name muted (FeedName).
 * @param name
 */
export function feedDisplayName( name: string | null | undefined ): string {
	return isUntitledFeed( name )
		? __( 'Untitled feed', 'feednetic' )
		: ( name as string ).trim();
}
