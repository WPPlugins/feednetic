import { feedDisplayName, isUntitledFeed } from '../feedName';

/**
 * A feed's name, or "Untitled feed" in a muted style when it has none.
 * @param root0
 * @param root0.name
 * @param root0.className
 */
export function FeedName( {
	name,
	className = '',
}: {
	name: string | null | undefined;
	className?: string;
} ) {
	const untitled = isUntitledFeed( name );
	return (
		<span
			className={ [ className, untitled ? 'fn-feed-name--untitled' : '' ]
				.filter( Boolean )
				.join( ' ' ) }
		>
			{ feedDisplayName( name ) }
		</span>
	);
}
