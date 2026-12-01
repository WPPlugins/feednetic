import { useState, useEffect, useRef, createPortal } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from './components/ToastContext';
import { NetworkBadge } from './components/NetworkBadge';
import { accountHandle } from './handle';
import { links } from './links';
import {
	startConnect,
	listFacebookPages,
	claimFacebookPages,
	getSources,
} from './api';
import type { FacebookPage, Source } from './types';
import {
	rememberReconnect,
	reconnectTarget,
	type ReconnectTarget,
} from './reconnectTarget';

type ConnectView = 'main' | 'pages';

type Props = {
	onClose: () => void;
	onConnected?: () => void;
	initialPagesToken?: string;
	/** Shown at the top after a redirect, e.g. Facebook returned zero Pages. */
	initialNotice?: 'no_pages';
	/** Opened from an account's "Reconnect": that account is preselected. */
	reconnect?: ReconnectTarget;
};

function getPortalRoot(): Element {
	return document.querySelector( '.feednetic-app' ) ?? document.body;
}

export function ConnectModal( {
	onClose,
	onConnected,
	initialPagesToken,
	initialNotice,
	reconnect,
}: Props ) {
	const [ view, setView ] = useState< ConnectView >(
		initialPagesToken ? 'pages' : 'main'
	);
	const [ fbPagesToken, setFbPagesToken ] = useState< string | null >(
		initialPagesToken ?? null
	);
	const [ mainError, setMainError ] = useState< string | null >( null );
	const dialogRef = useRef< HTMLDivElement >( null );

	// Remember the account being reconnected across the OAuth redirect; a
	// plain "Connect account" forgets any earlier one. Back from the redirect
	// (pages token) the stored one is used.
	useEffect( () => {
		if ( reconnect ) {
			rememberReconnect( reconnect );
		} else if ( ! initialPagesToken ) {
			rememberReconnect( null );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );
	// Which button started an OAuth redirect (e.g. "instagram", "fb-retry"):
	// from the click until the browser leaves, every redirect button is
	// disabled and further clicks are ignored (the ref blocks a second click
	// before React re-renders). Cleared on failure, on the Pages step, and
	// when the browser restores this page from the back/forward cache.
	const [ redirecting, setRedirecting ] = useState< string | null >( null );
	const redirectBusy = useRef( false );

	const relayMut = useMutation( {
		mutationFn: ( network: string ) => startConnect( network ),
		onMutate: () => setMainError( null ),
		onSuccess: ( data, network ) => {
			if (
				network === 'facebook' &&
				data.connect_url.startsWith( '__fb_pages_token__:' )
			) {
				redirectBusy.current = false;
				setRedirecting( null );
				setFbPagesToken(
					data.connect_url.replace( '__fb_pages_token__:', '' )
				);
				setView( 'pages' );
			} else {
				// Stays "Redirecting…" until the browser leaves the page.
				window.location.href = data.connect_url;
			}
		},
		onError: ( err: Error ) => {
			redirectBusy.current = false;
			setRedirecting( null );
			setMainError( err.message );
		},
	} );

	function startRedirect( network: string, key: string = network ) {
		if ( redirectBusy.current ) {
			return;
		}
		redirectBusy.current = true;
		setRedirecting( key );
		relayMut.mutate( network );
	}

	// Back button: a page restored from the back/forward cache must not keep
	// its buttons in the "Redirecting…" state.
	useEffect( () => {
		function onPageShow( e: PageTransitionEvent ) {
			if ( e.persisted ) {
				redirectBusy.current = false;
				setRedirecting( null );
				relayMut.reset();
			}
		}
		window.addEventListener( 'pageshow', onPageShow );
		return () => window.removeEventListener( 'pageshow', onPageShow );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	useEffect( () => {
		function onKey( e: KeyboardEvent ) {
			if ( e.key === 'Escape' ) {
				onClose();
			}
			if ( e.key === 'Tab' && dialogRef.current ) {
				trapFocus( e, dialogRef.current );
			}
		}
		document.addEventListener( 'keydown', onKey );
		return () => document.removeEventListener( 'keydown', onKey );
	}, [ onClose ] );

	useEffect( () => {
		dialogRef.current?.focus();
	}, [] );

	function onBackdrop( e: React.MouseEvent ) {
		if ( e.target === e.currentTarget ) {
			onClose();
		}
	}

	const handleConnected = onConnected ?? onClose;

	const content = (
		<div
			className="fn-cd-overlay"
			onMouseDown={ onBackdrop }
			role="presentation"
		>
			<div
				className="fn-cd"
				role="dialog"
				aria-modal="true"
				aria-labelledby="fn-cd-title"
				tabIndex={ -1 }
				ref={ dialogRef }
			>
				{ view === 'main' && (
					<MainView
						redirecting={ redirecting }
						error={ mainError }
						noPages={ initialNotice === 'no_pages' }
						onConnect={ ( network ) => startRedirect( network ) }
						onClose={ onClose }
					/>
				) }
				{ view === 'pages' && fbPagesToken && (
					<PagesView
						pagesToken={ fbPagesToken }
						reconnect={ reconnect ?? reconnectTarget() }
						onBack={ () => setView( 'main' ) }
						redirecting={ redirecting }
						redirectError={ mainError }
						onReconnect={ ( key ) =>
							startRedirect( 'facebook', key )
						}
						onConnected={ handleConnected }
						onClose={ onClose }
					/>
				) }
			</div>
		</div>
	);

	return createPortal( content, getPortalRoot() );
}

// ── Redirect button ────────────────────────────────────────────────────────

/**
 * A button that starts an OAuth redirect. While any redirect is starting
 * (`redirecting` is set) every such button is aria-disabled and ignores clicks;
 * the one that was clicked shows a spinner and "Redirecting…" (aria-busy). It
 * stays focusable, and the dialog's close button keeps working.
 * @param root0
 * @param root0.id          This button's key.
 * @param root0.redirecting Key of the button that started a redirect, or null.
 * @param root0.className
 * @param root0.onClick
 * @param root0.children
 */
function RedirectButton( {
	id,
	redirecting,
	className,
	onClick,
	children,
}: {
	id: string;
	redirecting: string | null;
	className: string;
	onClick: () => void;
	children: React.ReactNode;
} ) {
	const busy = redirecting !== null;
	const mine = redirecting === id;
	return (
		<button
			type="button"
			className={ className }
			aria-disabled={ busy || undefined }
			aria-busy={ mine || undefined }
			onClick={ busy ? undefined : onClick }
		>
			{ mine ? (
				<>
					<span className="fn-btn-spinner" aria-hidden="true" />
					{ __( 'Redirecting…', 'feednetic' ) }
				</>
			) : (
				children
			) }
		</button>
	);
}

// ── Main view ──────────────────────────────────────────────────────────────

type MainViewProps = {
	/** Key of the button that started a redirect, or null. */
	redirecting: string | null;
	error: string | null;
	noPages?: boolean;
	onConnect: ( network: string ) => void;
	onClose: () => void;
};

/**
 * Facebook returned no Pages for this login — usually a Page managed only in
 * Meta Business Suite. Explains the fix and links the setup guide.
 */
export function NoPagesNotice() {
	return (
		<div className="fn-cd-inset-error fn-cd-no-pages" role="alert">
			<AlertIcon />
			<span>
				{ __(
					'No Pages found. If your Page is managed in Meta Business Suite, add yourself to the Page directly as an admin, then connect again.',
					'feednetic'
				) }{ ' ' }
				<a
					href={ links().setupGuide }
					target="_blank"
					rel="noopener noreferrer"
				>
					{ __( 'Open the setup guide', 'feednetic' ) }
				</a>
			</span>
		</div>
	);
}

function MainView( {
	redirecting,
	error,
	noPages,
	onConnect,
	onClose,
}: MainViewProps ) {
	return (
		<>
			<div className="fn-cd-header fn-cd-header--row">
				<div className="fn-cd-header-text">
					<h2 id="fn-cd-title" className="fn-cd-title">
						{ __( 'Connect an account', 'feednetic' ) }
					</h2>
					<p className="fn-cd-subtitle">
						{ __(
							'Choose where your posts come from. You can add more accounts later.',
							'feednetic'
						) }
					</p>
				</div>
				<button
					type="button"
					className="fn-cd-icon-btn"
					onClick={ onClose }
					aria-label={ __( 'Close', 'feednetic' ) }
				>
					<CloseIcon />
				</button>
			</div>

			{ noPages && <NoPagesNotice /> }

			{ error && (
				<div className="fn-cd-inset-error" role="alert">
					<AlertIcon />
					<span>{ error }</span>
				</div>
			) }

			<div className="fn-cd-cards">
				{ /* Instagram */ }
				<div className="fn-cd-card">
					<NetworkBadge
						network="instagram"
						size={ 36 }
						className="fn-cd-card-icon"
					/>
					<div className="fn-cd-card-info">
						<div className="fn-cd-card-name">
							{ __( 'Instagram', 'feednetic' ) }
						</div>
						<div className="fn-cd-card-desc">
							{ __( 'Business or Creator account', 'feednetic' ) }
						</div>
					</div>
					<RedirectButton
						className="fn-cd-btn fn-cd-btn--ink"
						id="instagram"
						redirecting={ redirecting }
						onClick={ () => onConnect( 'instagram' ) }
					>
						{ __( 'Continue with Instagram', 'feednetic' ) }
					</RedirectButton>
					<p className="fn-cd-card-hint">
						{ __(
							'Personal account? Switching to Creator is free.',
							'feednetic'
						) }{ ' ' }
						<a
							href={ links().setupGuide }
							target="_blank"
							rel="noopener noreferrer"
						>
							{ __( 'Learn how', 'feednetic' ) }
						</a>
					</p>
				</div>

				{ /* Facebook */ }
				<div className="fn-cd-card">
					<NetworkBadge
						network="facebook"
						size={ 36 }
						className="fn-cd-card-icon"
					/>
					<div className="fn-cd-card-info">
						<div className="fn-cd-card-name">
							{ __( 'Facebook Page', 'feednetic' ) }
						</div>
						<div className="fn-cd-card-desc">
							{ __( 'A Page you manage', 'feednetic' ) }
						</div>
					</div>
					<RedirectButton
						className="fn-cd-btn fn-cd-btn--ink"
						id="facebook"
						redirecting={ redirecting }
						onClick={ () => onConnect( 'facebook' ) }
					>
						{ __( 'Continue with Facebook', 'feednetic' ) }
					</RedirectButton>
					<p className="fn-cd-card-hint">
						{ __(
							"You'll choose which Pages to connect on the next step.",
							'feednetic'
						) }
					</p>
				</div>
			</div>

			<div className="fn-cd-footer">
				<div className="fn-cd-lock-note">
					<svg
						width="14"
						height="14"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="2"
						strokeLinecap="round"
						strokeLinejoin="round"
						aria-hidden="true"
					>
						<rect x="5" y="11" width="14" height="10" rx="2" />
						<path d="M8 11V8a4 4 0 0 1 8 0v3" />
					</svg>
					{ __(
						'Read-only access. Feednetic never posts for you.',
						'feednetic'
					) }
				</div>
			</div>
		</>
	);
}

// ── Pages view ─────────────────────────────────────────────────────────────

type PagesViewProps = {
	pagesToken: string;
	/** The account whose Reconnect opened this flow (preselected). */
	reconnect: ReconnectTarget | null;
	onBack: () => void;
	/** Key of the button that started a redirect, or null. */
	redirecting: string | null;
	/** A failed reconnect request. */
	redirectError: string | null;
	onReconnect: ( key: string ) => void;
	onConnected: () => void;
	onClose: () => void;
};

function PagesView( {
	pagesToken,
	reconnect,
	redirecting,
	redirectError,
	onReconnect,
	onConnected,
	onClose,
}: PagesViewProps ) {
	const [ selected, setSelected ] = useState< string[] >( [] );
	const [ error, setError ] = useState< string | null >( null );
	const [ token, setToken ] = useState( pagesToken );
	const queryClient = useQueryClient();
	const { addToast } = useToast();

	const { data: sourcesData } = useQuery( {
		queryKey: [ 'sources' ],
		queryFn: getSources,
	} );

	// This site's existing account for a listed Page (same network and id).
	const existingByKey = new Map< string, Source >(
		( sourcesData ?? [] ).map( ( s ) => [
			`${ s.network }:${ s.external_id }`,
			s,
		] )
	);
	const existingFor = ( page: FacebookPage ) =>
		existingByKey.get( `${ page.network }:${ page.id }` );
	// Active: "Already connected", not selectable (no duplicate). Disconnected,
	// expired or failing: selectable as "Reconnect" — confirming saves the new
	// token on that same account (same id; feeds and posts unchanged).
	const isWorking = ( s: Source ) =>
		s.status === 'active' && s.ui_status !== 'expired';
	const isConnected = ( page: FacebookPage ) => {
		const s = existingFor( page );
		return !! s && isWorking( s );
	};
	const isReconnect = ( page: FacebookPage ) => {
		const s = existingFor( page );
		return !! s && ! isWorking( s );
	};

	const { data, isLoading, isError } = useQuery( {
		queryKey: [ 'fb-pages', pagesToken ],
		queryFn: async () => {
			const result = await listFacebookPages( pagesToken );
			if ( result.pages_token ) {
				setToken( result.pages_token );
			}
			return result;
		},
	} );

	// Reconnect clicked for one account: preselect its Page (once).
	const preselected = useRef( false );
	useEffect( () => {
		if ( preselected.current || ! reconnect || ! data || ! sourcesData ) {
			return;
		}
		preselected.current = true;
		const target = sourcesData.find( ( s ) => s.id === reconnect.sourceId );
		const page = target
			? data.pages.find(
					( p ) =>
						p.id === target.external_id &&
						p.network === target.network
				)
			: undefined;
		if ( page && isReconnect( page ) ) {
			setSelected( ( prev ) =>
				prev.includes( page.id ) ? prev : [ ...prev, page.id ]
			);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ reconnect, data, sourcesData ] );

	const pagesById = new Map< string, FacebookPage >(
		( data?.pages ?? [] ).map( ( p ) => [ p.id, p ] )
	);
	const onlyReconnects =
		selected.length > 0 &&
		selected.every( ( id ) => {
			const page = pagesById.get( id );
			return !! page && isReconnect( page );
		} );

	const claimMut = useMutation( {
		mutationFn: () => claimFacebookPages( token, selected ),
		onSuccess: ( savedSources ) => {
			queryClient.invalidateQueries( { queryKey: [ 'sources' ] } );
			rememberReconnect( null );
			const count = savedSources.length;
			let message =
				count === 1
					? __( '1 Page connected', 'feednetic' )
					: count + ' ' + __( 'Pages connected', 'feednetic' );
			if ( onlyReconnects ) {
				message =
					count === 1
						? __( 'Page reconnected', 'feednetic' )
						: count + ' ' + __( 'Pages reconnected', 'feednetic' );
			}
			addToast( message, 'success' );
			onConnected();
		},
		onError: ( err: Error ) => setError( err.message ),
	} );

	function toggle( page: FacebookPage ) {
		const id = page.id;
		if ( isConnected( page ) ) {
			return;
		}
		setSelected( ( prev ) => {
			if ( prev.includes( id ) ) {
				return prev.filter( ( x ) => x !== id );
			}
			return [ ...prev, id ];
		} );
	}

	const n = selected.length;
	const connectLabelMulti =
		__( 'Connect', 'feednetic' ) +
		' ' +
		n +
		' ' +
		__( 'Pages', 'feednetic' );
	let connectLabel = connectLabelMulti;
	if ( n === 0 ) {
		connectLabel = __( 'Connect Pages', 'feednetic' );
	} else if ( n === 1 ) {
		connectLabel = onlyReconnects
			? __( 'Reconnect Page', 'feednetic' )
			: __( 'Connect 1 Page', 'feednetic' );
	} else if ( onlyReconnects ) {
		connectLabel =
			__( 'Reconnect', 'feednetic' ) +
			' ' +
			n +
			' ' +
			__( 'Pages', 'feednetic' );
	}

	return (
		<>
			<div className="fn-cd-header fn-cd-header--row">
				<div className="fn-cd-header-text">
					<h2 id="fn-cd-title" className="fn-cd-title">
						{ __( 'Choose Facebook Pages', 'feednetic' ) }
					</h2>
					<p className="fn-cd-subtitle">
						{ __(
							'Pick the Pages you want to show posts from.',
							'feednetic'
						) }
					</p>
				</div>
				<button
					type="button"
					className="fn-cd-icon-btn"
					onClick={ onClose }
					aria-label={ __( 'Close', 'feednetic' ) }
				>
					<CloseIcon />
				</button>
			</div>

			<div className="fn-cd-pages-account">
				<NetworkBadge
					network="facebook"
					size={ 22 }
					className="fn-cd-fb-dot"
				/>
				<span style={ { flex: 1 } }>
					{ __( 'Logged in to Facebook', 'feednetic' ) }
				</span>
				<RedirectButton
					className="fn-btn fn-btn--secondary fn-btn--sm fn-cd-use-another"
					id="fb-another"
					redirecting={ redirecting }
					onClick={ () => onReconnect( 'fb-another' ) }
				>
					{ __( 'Use another account', 'feednetic' ) }
				</RedirectButton>
			</div>

			{ redirectError && (
				<div
					className="fn-cd-inset-error fn-cd-inset-error--pages"
					role="alert"
				>
					<AlertIcon />
					<span>{ redirectError }</span>
				</div>
			) }

			{ error && (
				<div
					className="fn-cd-inset-error fn-cd-inset-error--pages"
					role="alert"
				>
					<AlertIcon />
					<span>{ error }</span>
				</div>
			) }

			<div className="fn-cd-pages-list">
				{ isLoading && (
					<p
						style={ {
							margin: 0,
							fontSize: 14,
							color: '#5E5B66',
							padding: '8px 0',
						} }
					>
						{ __( 'Loading pages…', 'feednetic' ) }
					</p>
				) }
				{ isError && (
					<p style={ { margin: 0, fontSize: 14, color: '#93000A' } }>
						{ __(
							'Failed to load pages. Please try again.',
							'feednetic'
						) }
					</p>
				) }
				{ data && data.pages.length === 0 && <NoPagesNotice /> }
				{ data?.pages.map( ( page ) => {
					const connected = isConnected( page );
					const reconnectable = isReconnect( page );
					const isSelected = selected.includes( page.id );
					let pageMeta = accountHandle( {
						username: page.username,
						network: 'facebook',
					} );
					if ( connected ) {
						pageMeta = __( 'Already connected', 'feednetic' );
					} else if ( reconnectable ) {
						pageMeta = __( 'Reconnect', 'feednetic' );
					}
					return (
						<label
							key={ page.id }
							htmlFor={ `fn-cd-page-${ page.id }` }
							className={
								'fn-cd-page-item' +
								( isSelected
									? ' fn-cd-page-item--selected'
									: '' ) +
								( connected
									? ' fn-cd-page-item--connected'
									: '' )
							}
						>
							<input
								id={ `fn-cd-page-${ page.id }` }
								type="checkbox"
								checked={ connected || isSelected }
								disabled={ connected }
								onChange={ () => toggle( page ) }
							/>
							<div
								className="fn-cd-page-avatar"
								aria-hidden="true"
							>
								{ page.avatar_url && (
									<img
										src={ page.avatar_url }
										alt=""
										width="40"
										height="40"
									/>
								) }
							</div>
							<div
								style={ {
									flex: 1,
									minWidth: 0,
									display: 'flex',
									flexDirection: 'column',
									gap: 2,
								} }
							>
								<span
									className={
										'fn-cd-page-name' +
										( connected
											? ' fn-cd-page-name--muted'
											: '' )
									}
								>
									{ page.name }
								</span>
								<span
									className={
										'fn-cd-page-meta' +
										( reconnectable
											? ' fn-cd-page-meta--reconnect'
											: '' )
									}
								>
									{ pageMeta }
								</span>
							</div>
						</label>
					);
				} ) }
				{ data && (
					<p className="fn-cd-page-help">
						{ __(
							"Don't see a Page? Make sure you're an admin of it and that you selected it in the Facebook window.",
							'feednetic'
						) }{ ' ' }
						<RedirectButton
							className="fn-link fn-link--button fn-link--inline"
							id="fb-retry"
							redirecting={ redirecting }
							onClick={ () => onReconnect( 'fb-retry' ) }
						>
							{ __( 'Try again', 'feednetic' ) }
						</RedirectButton>
					</p>
				) }
			</div>

			<div className="fn-cd-footer fn-cd-footer--end">
				<button
					type="button"
					className="fn-cd-btn fn-cd-btn--ghost"
					onClick={ onClose }
				>
					{ __( 'Cancel', 'feednetic' ) }
				</button>
				<button
					type="button"
					className="fn-cd-btn fn-cd-btn--primary"
					onClick={ () => claimMut.mutate() }
					disabled={ claimMut.isPending || selected.length === 0 }
				>
					{ claimMut.isPending
						? __( 'Connecting…', 'feednetic' )
						: connectLabel }
				</button>
			</div>
		</>
	);
}

// ── Shared icons ───────────────────────────────────────────────────────────

function CloseIcon() {
	return (
		<svg
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2.4"
			strokeLinecap="round"
			aria-hidden="true"
		>
			<path d="M6 6l12 12M18 6L6 18" />
		</svg>
	);
}

function AlertIcon() {
	return (
		<svg
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			style={ { flexShrink: 0, marginTop: 1 } }
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="10" />
			<line x1="12" y1="8" x2="12" y2="12" />
			<line x1="12" y1="16" x2="12.01" y2="16" />
		</svg>
	);
}

// ── Focus trap ─────────────────────────────────────────────────────────────

function trapFocus( e: KeyboardEvent, container: HTMLElement ) {
	const focusable = Array.from(
		container.querySelectorAll< HTMLElement >(
			'a, button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
		)
	);
	if ( focusable.length === 0 ) {
		return;
	}
	const first = focusable[ 0 ];
	const last = focusable[ focusable.length - 1 ];
	const activeEl = container.ownerDocument.activeElement;
	if ( e.shiftKey && activeEl === first ) {
		e.preventDefault();
		last.focus();
	} else if ( ! e.shiftKey && activeEl === last ) {
		e.preventDefault();
		first.focus();
	}
}
