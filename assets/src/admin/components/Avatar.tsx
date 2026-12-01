import { useState } from '@wordpress/element';
import { NetworkBadge, badgeSizeFor } from './NetworkBadge';

interface AvatarProps {
	src?: string | null;
	name: string;
	size?: number;
	network?: string;
}

export function Avatar( { src, name, size = 40, network }: AvatarProps ) {
	const [ imgFailed, setImgFailed ] = useState( false );

	const initials =
		name
			.split( ' ' )
			.filter( Boolean )
			.slice( 0, 2 )
			.map( ( w ) => w[ 0 ] )
			.join( '' )
			.toUpperCase() || name.slice( 0, 1 ).toUpperCase();

	const showInitials = ! src || imgFailed;

	return (
		<span className="fn-avatar" style={ { width: size, height: size } }>
			{ ! showInitials && (
				<img
					src={ src! }
					alt={ name }
					className="fn-avatar__img"
					width={ size }
					height={ size }
					onError={ () => setImgFailed( true ) }
				/>
			) }
			{ showInitials && (
				<span
					className="fn-avatar__initials"
					style={ {
						width: size,
						height: size,
						fontSize: size * 0.35,
					} }
					aria-hidden="true"
				>
					{ initials }
				</span>
			) }
			{ network && (
				<NetworkBadge
					network={ network }
					size={ badgeSizeFor( size ) }
					className="fn-avatar__badge"
				/>
			) }
		</span>
	);
}
