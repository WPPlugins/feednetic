import { useState, useEffect, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { TabBar } from './TabBar';
import { SourcesPage } from './SourcesPage';
import { FeedsPage } from './FeedsPage';
import { FeedEditor } from './FeedEditor';
import { PostsPage } from './PostsPage';
import { DashboardPage } from './DashboardPage';
import { UiKitView } from './views/UiKitView';
import { SettingsPage } from './SettingsPage';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ConnectModal } from './ConnectModal';
import { useToast } from './components/ToastContext';

type View =
	| 'dashboard'
	| 'feeds'
	| 'feed'
	| 'accounts'
	| 'posts'
	| 'settings'
	| 'ui-kit';

interface ViewState {
	view: View;
	feedId?: number | null;
	sourceId?: number | null;
}

function readViewFromUrl(): ViewState {
	const params = new URLSearchParams( window.location.search );
	const view = params.get( 'view' ) ?? '';
	const id = params.get( 'id' );
	const src = params.get( 'source' );
	const feedId = id ? parseInt( id, 10 ) || null : null;
	const sourceId = src ? parseInt( src, 10 ) || null : null;

	// Legacy compat
	if ( view === 'sources' ) {
		return { view: 'accounts' };
	}
	if ( view === 'feed-editor' ) {
		const legacyId = params.get( 'feed_id' );
		return {
			view: 'feed',
			feedId: legacyId ? parseInt( legacyId, 10 ) || null : null,
		};
	}

	const validViews: View[] = [
		'dashboard',
		'feeds',
		'feed',
		'accounts',
		'posts',
		'settings',
		'ui-kit',
	];
	const v = validViews.includes( view as View )
		? ( view as View )
		: 'dashboard';
	return { view: v, feedId, sourceId };
}

function buildUrl( state: ViewState ): string {
	const base = window.feednetic_admin?.adminUrl ?? window.location.href;
	const url = new URL( base );
	url.searchParams.set( 'view', state.view );
	if ( state.feedId ) {
		url.searchParams.set( 'id', String( state.feedId ) );
	} else {
		url.searchParams.delete( 'id' );
	}
	if ( state.sourceId ) {
		url.searchParams.set( 'source', String( state.sourceId ) );
	} else {
		url.searchParams.delete( 'source' );
	}
	url.searchParams.delete( 'feed_id' );
	return url.toString();
}

export function App() {
	const [ state, setState ] = useState< ViewState >( readViewFromUrl );
	const isDev = window.feednetic_admin?.isDev ?? false;
	const editorDirtyRef = useRef( false );
	const didFoldMenuRef = useRef( false );
	const [ leaveGuardPending, setLeaveGuardPending ] = useState<
		( () => void ) | null
	>( null );
	const [ postOauthPagesToken, setPostOauthPagesToken ] = useState<
		string | null
	>( null );
	const [ postOauthNoPages, setPostOauthNoPages ] = useState( false );
	const { addToast } = useToast();

	// Handle post-OAuth redirect params (?action=connected&pages_token=... or ?error=...).
	// Runs once on mount; performNav is not defined yet so we use setState directly.
	useEffect( () => {
		const params = new URLSearchParams( window.location.search );
		const pagesToken = params.get( 'pages_token' );
		// The server sends fn_error: WordPress removes "error" from admin URLs
		// (wp_removable_query_args → canonical URL) before this code runs.
		const error = params.get( 'fn_error' ) ?? params.get( 'error' );
		const action = params.get( 'action' );

		if ( pagesToken ) {
			setPostOauthPagesToken( pagesToken );
			setState( { view: 'accounts' } );
		} else if ( action === 'connected' ) {
			setState( { view: 'accounts' } );
			addToast( __( 'Account connected', 'feednetic' ), 'success' );
		} else if ( error === 'no_pages' ) {
			// Facebook login worked but returned no Pages: explain in the dialog.
			setState( { view: 'accounts' } );
			setPostOauthNoPages( true );
		} else if ( error ) {
			addToast(
				__( 'Connection failed. Please try again.', 'feednetic' ),
				'error'
			);
		}

		// Strip OAuth params from URL so the user doesn't re-trigger the modal on refresh.
		if ( pagesToken || error || action ) {
			const clean = new URL( window.location.href );
			[
				'pages_token',
				'fn_error',
				'error',
				'action',
				'network',
				'code',
				'state',
			].forEach( ( k ) => clean.searchParams.delete( k ) );
			window.history.replaceState( {}, '', clean.toString() );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// Browser back / forward support.
	useEffect( () => {
		function onPop() {
			setState( readViewFromUrl() );
		}
		window.addEventListener( 'popstate', onPop );
		return () => window.removeEventListener( 'popstate', onPop );
	}, [] );

	// Fold the WP admin menu when entering the editor; restore on leave.
	useEffect( () => {
		const body = document.body;
		if ( state.view === 'feed' ) {
			if ( ! body.classList.contains( 'folded' ) ) {
				body.classList.add( 'folded' );
				didFoldMenuRef.current = true;
				window.dispatchEvent( new Event( 'resize' ) );
			}
		} else if ( didFoldMenuRef.current ) {
			body.classList.remove( 'folded' );
			didFoldMenuRef.current = false;
			window.dispatchEvent( new Event( 'resize' ) );
		}
	}, [ state.view ] );

	function performNav( next: ViewState ) {
		window.history.pushState( {}, '', buildUrl( next ) );
		setState( next );
	}

	function nav( next: ViewState ) {
		if ( state.view === 'feed' && editorDirtyRef.current ) {
			setLeaveGuardPending( () => () => performNav( next ) );
			return;
		}
		performNav( next );
	}

	const { view, feedId, sourceId } = state;
	const isEditor = view === 'feed';

	let content: React.ReactNode;
	if ( view === 'accounts' ) {
		content = (
			<SourcesPage
				onViewPosts={ ( id ) => nav( { view: 'posts', sourceId: id } ) }
			/>
		);
	} else if ( view === 'feeds' ) {
		content = (
			<FeedsPage
				onEdit={ ( id ) => nav( { view: 'feed', feedId: id } ) }
			/>
		);
	} else if ( view === 'feed' ) {
		content = (
			<FeedEditor
				feedId={ feedId ?? null }
				onBack={ () => nav( { view: 'feeds' } ) }
				onDirtyChange={ ( dirty ) => {
					editorDirtyRef.current = dirty;
				} }
			/>
		);
	} else if ( view === 'posts' ) {
		content = (
			<PostsPage
				sourceId={ sourceId }
				onSourceChange={ ( id ) =>
					nav( { view: 'posts', sourceId: id } )
				}
				onConnect={ () => nav( { view: 'accounts' } ) }
			/>
		);
	} else if ( view === 'ui-kit' && isDev ) {
		content = <UiKitView />;
	} else if ( view === 'settings' ) {
		content = <SettingsPage />;
	} else {
		content = (
			<DashboardPage
				onEditFeed={ ( id ) => nav( { view: 'feed', feedId: id } ) }
				onViewFeeds={ () => nav( { view: 'feeds' } ) }
				onViewAccounts={ () => nav( { view: 'accounts' } ) }
			/>
		);
	}

	return (
		<div className="feednetic-app">
			<TabBar
				currentView={ view }
				onNav={ ( v ) => nav( { view: v as View } ) }
			/>
			<main
				className={ `fn-main${ isEditor ? ' fn-main--editor' : '' }` }
			>
				{ content }
			</main>

			{ postOauthNoPages && (
				<ConnectModal
					initialNotice="no_pages"
					onClose={ () => setPostOauthNoPages( false ) }
				/>
			) }

			{ postOauthPagesToken && (
				<ConnectModal
					initialPagesToken={ postOauthPagesToken }
					onClose={ () => setPostOauthPagesToken( null ) }
					onConnected={ () => setPostOauthPagesToken( null ) }
				/>
			) }

			{ leaveGuardPending !== null && (
				<ConfirmDialog
					open
					title={ __( 'Leave without saving?', 'feednetic' ) }
					message={ __(
						'Your unsaved changes will be lost.',
						'feednetic'
					) }
					confirmLabel={ __( 'Leave', 'feednetic' ) }
					onConfirm={ () => {
						editorDirtyRef.current = false;
						const fn = leaveGuardPending;
						setLeaveGuardPending( null );
						fn();
					} }
					onCancel={ () => setLeaveGuardPending( null ) }
				/>
			) }
		</div>
	);
}
