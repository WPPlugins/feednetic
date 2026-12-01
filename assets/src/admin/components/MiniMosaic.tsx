interface MiniMosaicProps {
	thumbs: Array< string | null >;
	size?: number;
	alt?: string;
}

export function MiniMosaic( { thumbs, size = 40, alt = '' }: MiniMosaicProps ) {
	const slots = [ ...thumbs.slice( 0, 4 ) ];
	while ( slots.length < 4 ) {
		slots.push( null );
	}

	return (
		<span
			className="fn-mini-mosaic"
			style={ { width: size, height: size } }
			role="img"
			aria-label={ alt }
		>
			{ slots.map( ( src, i ) =>
				src ? (
					<img
						key={ i }
						src={ src }
						alt=""
						className="fn-mini-mosaic__thumb"
						style={ { width: size / 2, height: size / 2 } }
					/>
				) : (
					<span
						key={ i }
						className="fn-mini-mosaic__placeholder"
						style={ { width: size / 2, height: size / 2 } }
					/>
				)
			) }
		</span>
	);
}
