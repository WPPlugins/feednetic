/**
 * Carousel: arrow buttons, keyboard and button states for every
 * .feednetic-carousel — on the first paint and for feeds inserted later (Pro's
 * AJAX load fires feednetic:feed-inserted; Load more appends posts). Listeners
 * are delegated on document, so a carousel added at any time works without
 * its own setup. Swipe is the track's native scroll (scroll-snap).
 */

const TRACK = '.feednetic-carousel__track';

function motionOk(): boolean {
	return ! window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
}

function parts( carousel: Element ) {
	return {
		track: carousel.querySelector< HTMLElement >( TRACK ),
		prev: carousel.querySelector< HTMLButtonElement >(
			'.feednetic-carousel__btn--prev'
		),
		next: carousel.querySelector< HTMLButtonElement >(
			'.feednetic-carousel__btn--next'
		),
	};
}

function updateButtons( carousel: Element ): void {
	const { track, prev, next } = parts( carousel );
	if ( ! track ) {
		return;
	}
	const max = track.scrollWidth - track.clientWidth;
	if ( prev ) {
		prev.disabled = track.scrollLeft <= 2;
	}
	if ( next ) {
		next.disabled = max <= 2 || track.scrollLeft >= max - 2;
	}
}

/**
 * One slide (first visible post) plus the gap; the track width as fallback.
 * @param track
 */
function step( track: HTMLElement ): number {
	const item = Array.from( track.children ).find(
		( el ): el is HTMLElement =>
			el instanceof HTMLElement && el.offsetWidth > 0
	);
	if ( ! item ) {
		return track.clientWidth;
	}
	const gap = parseFloat( getComputedStyle( track ).columnGap ) || 0;
	return item.offsetWidth + gap;
}

function slide( track: HTMLElement, direction: number ): void {
	const max = track.scrollWidth - track.clientWidth;
	const target = Math.max(
		0,
		Math.min( max, track.scrollLeft + direction * step( track ) )
	);
	track.scrollTo( {
		left: target,
		behavior: motionOk() ? 'smooth' : 'auto',
	} );
}

const observed = new WeakSet< Element >();
const resize =
	typeof ResizeObserver === 'undefined'
		? null
		: new ResizeObserver( ( entries ) => {
				for ( const entry of entries ) {
					const carousel = entry.target.closest(
						'.feednetic-carousel'
					);
					if ( carousel ) {
						updateButtons( carousel );
					}
				}
			} );

/**
 * Button states now and whenever the track's size changes (images, resize).
 * @param root
 */
function setUp( root: ParentNode ): void {
	root.querySelectorAll( '.feednetic-carousel' ).forEach( ( carousel ) => {
		const { track } = parts( carousel );
		if ( track && ! observed.has( track ) ) {
			observed.add( track );
			resize?.observe( track );
		}
		updateButtons( carousel );
	} );
}

document.addEventListener( 'click', ( e ) => {
	const btn = ( e.target as Element | null )?.closest< HTMLButtonElement >(
		'.feednetic-carousel__btn'
	);
	const carousel = btn?.closest( '.feednetic-carousel' );
	const track = carousel ? parts( carousel ).track : null;
	if ( ! btn || ! track || btn.disabled ) {
		return;
	}
	e.preventDefault();
	slide(
		track,
		btn.classList.contains( 'feednetic-carousel__btn--prev' ) ? -1 : 1
	);
} );

// Scroll does not bubble; capture it for every track on the page.
document.addEventListener(
	'scroll',
	( e ) => {
		const track = e.target;
		if ( track instanceof HTMLElement && track.matches( TRACK ) ) {
			const carousel = track.closest( '.feednetic-carousel' );
			if ( carousel ) {
				updateButtons( carousel );
			}
		}
	},
	{ capture: true, passive: true }
);

// Keyboard on the focused track: ← / → one slide, Home / End to the ends.
document.addEventListener( 'keydown', ( e ) => {
	const track = e.target;
	if ( ! ( track instanceof HTMLElement ) || ! track.matches( TRACK ) ) {
		return;
	}
	const behavior = motionOk() ? 'smooth' : 'auto';
	if ( e.key === 'ArrowRight' || e.key === 'ArrowLeft' ) {
		e.preventDefault();
		slide( track, e.key === 'ArrowRight' ? 1 : -1 );
	} else if ( e.key === 'Home' ) {
		e.preventDefault();
		track.scrollTo( { left: 0, behavior } );
	} else if ( e.key === 'End' ) {
		e.preventDefault();
		track.scrollTo( { left: track.scrollWidth, behavior } );
	}
} );

// Feeds inserted after load (Pro AJAX load).
document.addEventListener( 'feednetic:feed-inserted', ( e ) => {
	const root = e.target;
	if ( root instanceof HTMLElement ) {
		setUp( root.parentNode ?? root );
	}
} );

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', () => setUp( document ) );
} else {
	setUp( document );
}
