import './style.css';
import './lightbox';
import './carousel';

declare global {
	interface Window {
		feednetic?: { restUrl: string };
	}
}

document.addEventListener( 'click', ( e: MouseEvent ) => {
	const btn = ( e.target as Element ).closest< HTMLButtonElement >(
		'.feednetic-load-more'
	);
	if ( ! btn ) {
		return;
	}

	e.preventDefault();

	const feedId = btn.dataset.feedId;
	const wrapper = btn.closest( '.feednetic-feed' );

	if ( ! feedId || ! wrapper || btn.disabled ) {
		return;
	}

	// Continue from exactly the rows already shown, in steps of the feed's
	// "Number of posts" (both rendered by the server on the button).
	const offset = parseInt( btn.dataset.offset ?? '0', 10 );
	const perPage = parseInt( btn.dataset.perPage ?? '0', 10 );

	btn.disabled = true;
	btn.classList.add( 'feednetic-load-more--loading' );

	const restUrl = ( window.feednetic?.restUrl ?? '/wp-json/' ).replace(
		/\/$/,
		''
	);
	const base = `${ restUrl }/feednetic/v1/feeds/${ feedId }/posts`;
	const sep = base.includes( '?' ) ? '&' : '?';
	const url =
		`${ base }${ sep }offset=${ offset }` +
		( perPage > 0 ? `&per_page=${ perPage }` : '' );

	const done = () => {
		btn.disabled = false;
		btn.classList.remove( 'feednetic-load-more--loading' );
	};
	// Nothing more can load (no posts left, a draft or unsaved feed in the
	// editor preview, a deleted feed): remove the button — never leave it
	// spinning or clickable without effect.
	const finish = () =>
		btn.closest( '.feednetic-load-more-wrapper' )?.remove();

	fetch( url, { headers: { Accept: 'application/json' } } )
		.then( ( r ) => {
			if ( r.status === 404 ) {
				return null;
			}
			if ( ! r.ok ) {
				throw new Error( String( r.status ) );
			}
			return r.json() as Promise< {
				html: string;
				has_more: boolean;
				next_offset: number;
			} >;
		} )
		.then( ( data ) => {
			if ( ! data ) {
				finish();
				return;
			}
			const container = wrapper.querySelector< Element >(
				'.feednetic-grid, .feednetic-carousel__track'
			);
			let added = 0;
			if ( container && data.html ) {
				// Use <template> so the parser runs in an inert fragment — inline scripts
				// are not executed even after nodes are moved to the live document.
				const tpl = document.createElement( 'template' );
				tpl.innerHTML = data.html;
				const frag = tpl.content;
				added = frag.querySelectorAll(
					'[data-feednetic-post-id]'
				).length;
				while ( frag.firstChild ) {
					container.appendChild( frag.firstChild );
				}
				// Refresh carousel button states after new items are appended.
				container.dispatchEvent( new Event( 'scroll' ) );
			}
			const next = Number( data.next_offset );
			// More rows exist and the offset moved on: keep the button, even if
			// this step rendered no tile (rows without anything to show).
			if ( data.has_more && Number.isFinite( next ) && next > offset ) {
				btn.dataset.offset = String( next );
				done();
				return;
			}
			if ( added === 0 || ! data.has_more ) {
				finish();
				return;
			}
			done();
		} )
		.catch( () => {
			// Network or server error: ready to try again.
			done();
		} );
} );
