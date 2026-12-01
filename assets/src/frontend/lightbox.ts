interface LbImage {
	/** Image URL; empty for a text-only post (then `text` is shown). */
	src: string;
	/** Every stored size ("url 320w, url 640w, …"): the browser picks one. */
	srcset?: string;
	text?: string;
	alt: string;
	caption: string;
	permalink: string;
	viewLabel: string;
	/** Add-ons may attach extra keys through feednetic/render/lightbox_items. */
	[ key: string ]: unknown;
}

/** Where an image sits: its post among the feed's posts, its photo in the post. */
interface LbPosition {
	post: number;
	posts: number;
	photo: number;
	photos: number;
}

let overlay: HTMLDivElement | null = null;
let images: LbImage[] = [];
let positions: LbPosition[] = [];
let currentIdx = 0;
let prevFocus: HTMLElement | null = null;
let touchStartX = 0;
/** Bumped on every move: a load that finishes for an older item is ignored. */
let loadToken = 0;

/** Displayed size: the panel is at most ~92vw wide (and 1080px of image). */
const LB_SIZES = '(max-width: 600px) 100vw, min(92vw, 1080px)';

function lbText( key: 'imageError' | 'loading', fallback: string ): string {
	const i18n = (
		window as unknown as {
			feednetic?: { i18n?: Record< string, string | undefined > };
		}
	 ).feednetic?.i18n;
	return i18n?.[ key ] || fallback;
}

/** Preloaders kept alive so the browser keeps (and finishes) the requests. */
const preloaded = new Map< string, HTMLImageElement >();

function loader( img: LbImage ): HTMLImageElement {
	const key = `${ img.src }|${ img.srcset ?? '' }`;
	const known = preloaded.get( key );
	if ( known ) {
		return known;
	}
	const el = new Image();
	el.decoding = 'async';
	if ( img.srcset ) {
		el.sizes = LB_SIZES;
		el.srcset = img.srcset;
	}
	el.src = img.src;
	preloaded.set( key, el );
	// A failed load is not kept: the next attempt tries again.
	el.addEventListener( 'error', () => preloaded.delete( key ), {
		once: true,
	} );
	return el;
}

/**
 * The neighbours (and the next post's first photo), so a move is instant.
 * @param idx
 */
function preloadAround( idx: number ): void {
	const wanted = new Set< number >( [ idx - 1, idx + 1 ] );
	const here = positions[ idx ];
	if ( here ) {
		const nextPost = positions.findIndex(
			( p, i ) => i > idx && p.post === here.post + 1 && p.photo === 1
		);
		if ( nextPost >= 0 ) {
			wanted.add( nextPost );
		}
	}
	wanted.forEach( ( i ) => {
		const item = images[ i ];
		if ( item && item.src ) {
			loader( item );
		}
	} );
}

function buildOverlay(): HTMLDivElement {
	const el = document.createElement( 'div' );
	el.className = 'feednetic-lb';
	el.setAttribute( 'role', 'dialog' );
	el.setAttribute( 'aria-modal', 'true' );
	el.setAttribute( 'aria-label', 'Image lightbox' );

	// Only hardcoded markup — no user data in innerHTML.
	el.innerHTML =
		'<button class="feednetic-lb__close" type="button" aria-label="Close">×</button>' +
		'<button class="feednetic-lb__prev" type="button" aria-label="Previous">‹</button>' +
		'<button class="feednetic-lb__next" type="button" aria-label="Next">›</button>' +
		// One opaque panel holds the image AND its caption/actions, so the
		// page never shows through behind the text.
		'<div class="feednetic-lb__panel">' +
		'<div class="feednetic-lb__img-wrap">' +
		'<img class="feednetic-lb__img" src="" alt="" decoding="async">' +
		'<div class="feednetic-lb__text" hidden></div>' +
		'<div class="feednetic-lb__spinner" role="status" hidden></div>' +
		'<div class="feednetic-lb__error" hidden>' +
		'<p class="feednetic-lb__error-text"></p>' +
		'<a class="feednetic-lb__error-link" target="_blank" rel="noopener noreferrer"></a>' +
		'</div>' +
		'</div>' +
		'<div class="feednetic-lb__counter" aria-live="polite"></div>' +
		'<div class="feednetic-lb__photo" hidden></div>' +
		'<div class="feednetic-lb__meta">' +
		'<p class="feednetic-lb__caption"></p>' +
		'<a class="feednetic-lb__view-link" target="_blank" rel="noopener noreferrer"></a>' +
		'</div>' +
		'</div>';

	document.body.appendChild( el );

	el.querySelector( '.feednetic-lb__close' )!.addEventListener(
		'click',
		close
	);
	el.querySelector( '.feednetic-lb__prev' )!.addEventListener( 'click', () =>
		show( currentIdx - 1 )
	);
	el.querySelector( '.feednetic-lb__next' )!.addEventListener( 'click', () =>
		show( currentIdx + 1 )
	);

	// Close when clicking the backdrop.
	el.addEventListener( 'click', ( e: MouseEvent ) => {
		if ( e.target === el ) {
			close();
		}
	} );

	// Touch swipe: left = next, right = prev.
	el.addEventListener(
		'touchstart',
		( e: TouchEvent ) => {
			touchStartX = e.changedTouches[ 0 ].clientX;
		},
		{ passive: true }
	);
	el.addEventListener(
		'touchend',
		( e: TouchEvent ) => {
			const dx = e.changedTouches[ 0 ].clientX - touchStartX;
			if ( Math.abs( dx ) > 50 ) {
				if ( dx < 0 ) {
					show( currentIdx + 1 );
				} else {
					show( currentIdx - 1 );
				}
			}
		},
		{ passive: true }
	);

	return el;
}

function getOverlay(): HTMLDivElement {
	if ( ! overlay ) {
		overlay = buildOverlay();
	}
	return overlay;
}

function show( idx: number ): void {
	if ( ! images.length ) {
		return;
	}
	const target = Math.max( 0, Math.min( idx, images.length - 1 ) );
	// Already there (first/last item): nothing to do.
	if (
		target === currentIdx &&
		overlay?.classList.contains( 'feednetic-lb--open' )
	) {
		return;
	}
	currentIdx = target;
	// Everything but the image changes at once; the image follows when it is
	// loaded (spinner meanwhile), so the lightbox never looks stuck.
	render();
}

function render(): void {
	const img = images[ currentIdx ];
	if ( ! img ) {
		return;
	}
	const el = getOverlay();

	// All user data is set via property assignment or textContent — never innerHTML.
	const imgEl = el.querySelector< HTMLImageElement >( '.feednetic-lb__img' )!;
	const textEl = el.querySelector< HTMLElement >( '.feednetic-lb__text' )!;
	const spinner = el.querySelector< HTMLElement >(
		'.feednetic-lb__spinner'
	)!;
	const errorEl = el.querySelector< HTMLElement >( '.feednetic-lb__error' )!;
	const isText = ! img.src && typeof img.text === 'string';
	const token = ++loadToken;
	errorEl.hidden = true;
	textEl.hidden = ! isText;
	textEl.textContent = isText ? ( img.text as string ) : '';
	imgEl.alt = img.alt;
	if ( isText ) {
		imgEl.hidden = true;
		imgEl.removeAttribute( 'srcset' );
		imgEl.removeAttribute( 'src' );
		spinner.hidden = true;
		el.classList.remove( 'feednetic-lb--loading' );
	} else {
		const pre = loader( img );
		const reveal = (): void => {
			if ( token !== loadToken ) {
				return; // A newer move won.
			}
			if ( img.srcset ) {
				imgEl.sizes = LB_SIZES;
				imgEl.srcset = img.srcset;
			} else {
				imgEl.removeAttribute( 'srcset' );
			}
			imgEl.src = img.src;
			imgEl.hidden = false;
			spinner.hidden = true;
			el.classList.remove( 'feednetic-lb--loading' );
		};
		const fail = (): void => {
			if ( token !== loadToken ) {
				return;
			}
			spinner.hidden = true;
			el.classList.remove( 'feednetic-lb--loading' );
			imgEl.hidden = true;
			errorEl.hidden = false;
			errorEl.querySelector( '.feednetic-lb__error-text' )!.textContent =
				lbText( 'imageError', 'Couldn’t load this image' );
			const link = errorEl.querySelector< HTMLAnchorElement >(
				'.feednetic-lb__error-link'
			)!;
			const safe =
				img.permalink && /^https?:\/\//i.test( img.permalink )
					? img.permalink
					: '';
			link.href = safe;
			link.textContent = img.viewLabel;
			link.hidden = ! safe;
		};
		if ( pre.complete && pre.naturalWidth > 0 ) {
			reveal(); // Already loaded (preloaded or cached): no spinner.
		} else if ( pre.complete && pre.currentSrc ) {
			fail();
		} else {
			// The old image goes at once; a spinner holds the place.
			el.classList.add( 'feednetic-lb--loading' );
			spinner.setAttribute(
				'aria-label',
				lbText( 'loading', 'Loading image…' )
			);
			spinner.hidden = false;
			pre.addEventListener( 'load', reveal, { once: true } );
			pre.addEventListener( 'error', fail, { once: true } );
		}
		preloadAround( currentIdx );
	}

	// The counter counts posts (the tiles in the feed), not images; an album
	// post shows its photo number separately ("2 / 4"). The arrows still step
	// through every photo.
	const counter = el.querySelector( '.feednetic-lb__counter' )!;
	const pos = positions[ currentIdx ];
	counter.textContent =
		pos && pos.posts > 1 ? `${ pos.post } / ${ pos.posts }` : '';
	const photo = el.querySelector< HTMLElement >( '.feednetic-lb__photo' )!;
	photo.textContent =
		pos && pos.photos > 1 ? `${ pos.photo } / ${ pos.photos }` : '';
	photo.hidden = ! pos || pos.photos < 2;

	const captionEl = el.querySelector< HTMLElement >(
		'.feednetic-lb__caption'
	)!;
	captionEl.textContent = img.caption;
	captionEl.hidden = ! img.caption;

	const viewLink = el.querySelector< HTMLAnchorElement >(
		'.feednetic-lb__view-link'
	)!;
	// Accept only http/https — prevents javascript: URI injection from a compromised permalink value.
	const safePermalink =
		img.permalink && /^https?:\/\//i.test( img.permalink )
			? img.permalink
			: '';
	// A video shows its thumbnail with a play mark; "Watch on …" opens it.
	el.classList.toggle( 'feednetic-lb--video', img.video === true );
	viewLink.href = safePermalink;
	viewLink.textContent = img.viewLabel;
	viewLink.hidden = ! safePermalink;

	// Extension point: lets add-on scripts decorate the meta area for this item.
	el.dispatchEvent(
		new CustomEvent( 'feednetic:lightbox-item', {
			bubbles: true,
			detail: {
				root: el,
				meta: el.querySelector( '.feednetic-lb__meta' ),
				item: img,
			},
		} )
	);

	const prevBtn = el.querySelector< HTMLButtonElement >(
		'.feednetic-lb__prev'
	)!;
	const nextBtn = el.querySelector< HTMLButtonElement >(
		'.feednetic-lb__next'
	)!;
	prevBtn.disabled = currentIdx === 0;
	nextBtn.disabled = currentIdx === images.length - 1;
}

function open( imgs: LbImage[], where: LbPosition[], startIdx: number ): void {
	images = imgs;
	positions = where;
	currentIdx = -1; // force the first render
	prevFocus = ( overlay?.ownerDocument ?? document )
		.activeElement as HTMLElement | null;

	const el = getOverlay();
	show( startIdx );
	el.classList.add( 'feednetic-lb--open' );
	document.body.style.overflow = 'hidden';
	el.querySelector< HTMLElement >( '.feednetic-lb__close' )?.focus();
}

function close(): void {
	const el = getOverlay();
	el.classList.remove( 'feednetic-lb--open' );
	document.body.style.overflow = '';
	images = [];
	prevFocus?.focus();
	prevFocus = null;
}

document.addEventListener( 'keydown', ( e: KeyboardEvent ) => {
	if ( ! overlay?.classList.contains( 'feednetic-lb--open' ) ) {
		return;
	}

	if ( e.key === 'Escape' ) {
		close();
		e.preventDefault();
	} else if ( e.key === 'ArrowLeft' ) {
		show( currentIdx - 1 );
		e.preventDefault();
	} else if ( e.key === 'ArrowRight' ) {
		show( currentIdx + 1 );
		e.preventDefault();
	} else if ( e.key === 'Tab' ) {
		// Trap focus within the lightbox.
		const focusable = Array.from(
			overlay.querySelectorAll< HTMLElement >(
				'button:not([disabled]), a[href]'
			)
		);
		const first = focusable[ 0 ];
		const last = focusable[ focusable.length - 1 ];
		const activeEl = overlay.ownerDocument.activeElement;
		if ( e.shiftKey && activeEl === first ) {
			last.focus();
			e.preventDefault();
		} else if ( ! e.shiftKey && activeEl === last ) {
			first.focus();
			e.preventDefault();
		}
	}
} );

document.addEventListener( 'click', ( e: MouseEvent ) => {
	const link = ( e.target as Element ).closest< HTMLElement >(
		'[data-feednetic-lightbox]'
	);
	if ( ! link ) {
		return;
	}

	e.preventDefault();

	// Navigate across every post of the same feed (in page order, including
	// posts appended by "Load more"), not only the clicked post's images.
	const root = link.closest( '.feednetic-feed' );
	const tiles = root
		? Array.from(
				root.querySelectorAll< HTMLElement >(
					'[data-feednetic-lightbox]'
				)
			)
		: [ link ];

	// Built from the tiles in the feed right now, so posts added by "Load
	// more" are counted the next time the lightbox opens.
	const perTile = tiles
		.map( ( tile ) => ( { tile, items: parseItems( tile ) } ) )
		.filter( ( t ) => t.items.length > 0 );
	const all: LbImage[] = [];
	const where: LbPosition[] = [];
	let startIdx = 0;
	perTile.forEach( ( { tile, items }, postIdx ) => {
		if ( tile === link ) {
			startIdx = all.length;
		}
		items.forEach( ( item, photoIdx ) => {
			all.push( item );
			where.push( {
				post: postIdx + 1,
				posts: perTile.length,
				photo: photoIdx + 1,
				photos: items.length,
			} );
		} );
	} );
	if ( ! all.length ) {
		return;
	}

	open( all, where, startIdx );
} );

function parseItems( el: HTMLElement ): LbImage[] {
	try {
		const parsed = JSON.parse(
			el.getAttribute( 'data-feednetic-lightbox' ) ?? '[]'
		) as unknown;
		return Array.isArray( parsed )
			? ( parsed as LbImage[] ).filter(
					( i ) =>
						i &&
						( ( typeof i.src === 'string' && i.src !== '' ) ||
							( typeof i.text === 'string' && i.text !== '' ) )
				)
			: [];
	} catch {
		return [];
	}
}
