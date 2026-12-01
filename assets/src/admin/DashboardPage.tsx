import {
	createInterpolateElement,
	Fragment,
	useEffect,
	useState,
	useRef,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
	AlertCircle,
	ArrowRight,
	Check,
	Heart,
	Image as ImageIcon,
	MessageCircle,
	PartyPopper,
	Plus,
	RefreshCw,
} from 'lucide-react';
import {
	acknowledgeOnboardingComplete,
	dismissOnboarding,
	dismissAlerts,
	createFeed,
	getDashboard,
	getSources,
	refreshSource,
	retryFailedMedia,
} from './api';
import {
	Avatar,
	Button,
	Card,
	EmptyState,
	MiniMosaic,
	Pill,
	Skeleton,
	useToast,
	CopyButton,
} from './components';
import { reconnectOf } from './reconnectTarget';
import { ConnectModal } from './ConnectModal';
import { Attention } from './DashboardAttention';
import { blankFeedPayload } from './newFeed';
import { FeedName } from './components/FeedName';
import { sourceStatus } from './sourceStatus';
import { formatAgo, formatIn, formatMegabytes } from './time';
import { links as externalLinks } from './links';
import type {
	Dashboard,
	DashboardAccount,
	DashboardFeed,
	DashboardTopPost,
	Source,
} from './types';

const DOCS_URL = externalLinks().docs;
const SETUP_GUIDE_URL = externalLinks().setupGuide;

interface DashboardPageProps {
	onEditFeed: ( feedId: number ) => void;
	onViewFeeds: () => void;
	onViewAccounts: () => void;
}

type ConnectTarget = { network?: string; sourceId?: number } | null;

function compact( n: number ): string {
	return new Intl.NumberFormat( undefined, {
		notation: 'compact',
		maximumFractionDigits: 1,
	} ).format( n );
}

function shortcodeFor( feedId: number ): string {
	return `[feednetic id="${ feedId }"]`;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function DashboardPage( {
	onEditFeed,
	onViewFeeds,
	onViewAccounts,
}: DashboardPageProps ) {
	const qc = useQueryClient();
	const { addToast } = useToast();
	const [ connectTarget, setConnectTarget ] =
		useState< ConnectTarget >( null );
	// "You're all set" is served once by the API; keep showing it until dismissed
	// so a background refetch doesn't swap the view out from under the user.
	const [ allSet, setAllSet ] = useState( false );

	const { data, isLoading, isError, error, refetch } = useQuery( {
		queryKey: [ 'dashboard' ],
		queryFn: getDashboard,
		refetchOnWindowFocus: false,
	} );

	const { data: sources = [] } = useQuery< Source[] >( {
		queryKey: [ 'sources' ],
		queryFn: getSources,
	} );

	// Shown once per page load: after "Go to dashboard" the cached response
	// still says show_all_set, which must not bring the card back.
	const allSetShown = useRef( false );
	const ackDone = useRef< Promise< unknown > | null >( null );
	useEffect( () => {
		if ( data?.onboarding.show_all_set && ! allSetShown.current ) {
			allSetShown.current = true;
			setAllSet( true );
			// Mark it as seen so the next load goes straight to the returning view.
			ackDone.current = acknowledgeOnboardingComplete().catch(
				() => undefined
			);
		}
	}, [ data?.onboarding.show_all_set ] );

	/**
	 * "Go to dashboard": switch to the returning view at once. The cached
	 * response still says show_guide / show_all_set, so update it now, then
	 * refetch once the "seen" acknowledgement has been saved.
	 */
	function leaveAllSet() {
		const current = qc.getQueryData< Dashboard >( [ 'dashboard' ] );
		if ( current ) {
			qc.setQueryData< Dashboard >( [ 'dashboard' ], {
				...current,
				onboarding: {
					...current.onboarding,
					show_guide: false,
					show_all_set: false,
				},
			} );
		}
		setAllSet( false );
		Promise.resolve( ackDone.current ).finally( () =>
			qc.invalidateQueries( { queryKey: [ 'dashboard' ] } )
		);
	}

	const createMut = useMutation( {
		mutationFn: () => createFeed( blankFeedPayload( sources ) ),
		onSuccess: ( feed ) => {
			qc.invalidateQueries( { queryKey: [ 'feeds' ] } );
			qc.invalidateQueries( { queryKey: [ 'dashboard' ] } );
			onEditFeed( feed.id );
		},
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	const dismissMut = useMutation( {
		mutationFn: dismissOnboarding,
		onSuccess: () => qc.invalidateQueries( { queryKey: [ 'dashboard' ] } ),
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	// Optimistic: the alert leaves at once; a failed request puts it back.
	const dismissAlertsMut = useMutation( {
		mutationFn: dismissAlerts,
		onMutate: async ( keys: string[] ) => {
			await qc.cancelQueries( { queryKey: [ 'dashboard' ] } );
			const previous = qc.getQueryData< Dashboard >( [ 'dashboard' ] );
			if ( previous ) {
				qc.setQueryData< Dashboard >( [ 'dashboard' ], {
					...previous,
					attention: previous.attention.filter(
						( a ) => ! keys.includes( a.key )
					),
				} );
			}
			return { previous };
		},
		onError: ( err: Error, _keys, context ) => {
			if ( context?.previous ) {
				qc.setQueryData( [ 'dashboard' ], context.previous );
			}
			addToast( err.message, 'error' );
		},
		onSettled: () => qc.invalidateQueries( { queryKey: [ 'dashboard' ] } ),
	} );

	const retryMut = useMutation( {
		mutationFn: retryFailedMedia,
		onSuccess: () => {
			addToast( __( 'Retrying failed images…', 'feednetic' ), 'success' );
			qc.invalidateQueries( { queryKey: [ 'dashboard' ] } );
		},
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	// "Retry now" for an account whose sync failed with no retry scheduled.
	const refreshSourceMut = useMutation( {
		mutationFn: ( id: number ) => refreshSource( id ),
		onSuccess: () => {
			addToast( __( 'Refresh scheduled', 'feednetic' ), 'success' );
			qc.invalidateQueries( { queryKey: [ 'sources' ] } );
			qc.invalidateQueries( { queryKey: [ 'dashboard' ] } );
		},
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	/** "+ New feed" needs an account to pull posts from; otherwise start by connecting one. */
	function newFeed() {
		if ( ! data?.onboarding.has_source ) {
			setConnectTarget( {} );
			return;
		}
		createMut.mutate();
	}

	const connectModal = connectTarget !== null && (
		<ConnectModal
			defaultNetwork={ connectTarget.network }
			reconnect={ reconnectOf( connectTarget ) }
			onClose={ () => setConnectTarget( null ) }
			onConnected={ () => {
				setConnectTarget( null );
				qc.invalidateQueries( { queryKey: [ 'sources' ] } );
				qc.invalidateQueries( { queryKey: [ 'dashboard' ] } );
			} }
		/>
	);

	if ( isLoading ) {
		return <DashboardSkeleton />;
	}

	if ( isError || ! data ) {
		return (
			<div className="fn-page">
				<EmptyState
					icon={ <AlertCircle size={ 24 } /> }
					title={ __( "Couldn't load the dashboard", 'feednetic' ) }
					description={ ( error as Error | null )?.message }
					action={
						<Button variant="secondary" onClick={ () => refetch() }>
							{ __( 'Try again', 'feednetic' ) }
						</Button>
					}
				/>
			</div>
		);
	}

	if ( allSet ) {
		return (
			<div className="fn-page fn-dash">
				<AllSetCard onContinue={ leaveAllSet } />
			</div>
		);
	}

	if ( data.onboarding.show_guide ) {
		return (
			<div className="fn-page fn-dash">
				<FirstRun
					data={ data }
					creating={ createMut.isPending }
					dismissing={ dismissMut.isPending }
					onConnect={ () => setConnectTarget( {} ) }
					onCreateFeed={ () => createMut.mutate() }
					onSkip={ () => dismissMut.mutate() }
				/>
				{ connectModal }
			</div>
		);
	}

	return (
		<div className="fn-page fn-dash">
			<div className="fn-page-header">
				<div>
					<h1 className="fn-page-title">
						{ __( 'Dashboard', 'feednetic' ) }
					</h1>
					<p className="fn-page-subtitle">
						{ __(
							'Overview of your feeds and accounts.',
							'feednetic'
						) }
					</p>
				</div>
			</div>

			{ data.attention.length > 0 && (
				<Attention
					items={ data.attention }
					retrying={ retryMut.isPending }
					onReconnect={ ( network, sourceId ) =>
						setConnectTarget( { network, sourceId } )
					}
					onRetry={ () => retryMut.mutate() }
					onRetrySource={ ( id ) => refreshSourceMut.mutate( id ) }
					retryingSource={ refreshSourceMut.isPending }
					onEditFeed={ onEditFeed }
					onDismiss={ ( keys ) => dismissAlertsMut.mutate( keys ) }
				/>
			) }

			<div className="fn-dash__columns">
				<FeedsCard
					feeds={ data.feeds }
					total={ data.feeds_total ?? data.feeds.length }
					creating={ createMut.isPending }
					onNewFeed={ newFeed }
					onEditFeed={ onEditFeed }
					onViewFeeds={ onViewFeeds }
				/>
				<AccountsCard
					accounts={ data.accounts }
					total={ data.accounts_total ?? data.accounts.length }
					onConnect={ () => setConnectTarget( {} ) }
					onViewAccounts={ onViewAccounts }
					onReconnect={ ( network, sourceId ) =>
						setConnectTarget( { network, sourceId } )
					}
					onRetry={ ( id ) => refreshSourceMut.mutate( id ) }
					retrying={ refreshSourceMut.isPending }
				/>
			</div>

			{ data.top_posts.length > 0 && (
				<TopPosts posts={ data.top_posts } />
			) }

			<SyncFooter sync={ data.sync } />
			{ connectModal }
		</div>
	);
}

// ── Loading ───────────────────────────────────────────────────────────────────

function DashboardSkeleton() {
	return (
		<div className="fn-page fn-dash" aria-busy="true">
			{ /* The real title, so it does not move when the data arrives. */ }
			<div className="fn-page-header">
				<div>
					<h1 className="fn-page-title">
						{ __( 'Dashboard', 'feednetic' ) }
					</h1>
					<p className="fn-page-subtitle">
						{ __(
							'Overview of your feeds and accounts.',
							'feednetic'
						) }
					</p>
				</div>
			</div>
			<div className="fn-dash__columns">
				<Skeleton height={ 280 } radius={ 12 } />
				<Skeleton height={ 280 } radius={ 12 } />
			</div>
		</div>
	);
}

// ── First run ─────────────────────────────────────────────────────────────────

interface FirstRunProps {
	data: Dashboard;
	creating: boolean;
	dismissing: boolean;
	onConnect: () => void;
	onCreateFeed: () => void;
	onSkip: () => void;
}

function FirstRun( {
	data,
	creating,
	dismissing,
	onConnect,
	onCreateFeed,
	onSkip,
}: FirstRunProps ) {
	const ob = data.onboarding;
	const done = [ ob.has_source, ob.has_feed, ob.has_placement ];
	const completed = done.filter( Boolean ).length;
	const currentIndex = done.indexOf( false );

	// Step 3 needs a concrete feed: prefer a published one.
	const shortcodeFeed =
		data.feeds.find( ( f ) => f.status === 'publish' ) ?? data.feeds[ 0 ];

	const steps = [
		{
			title: __( 'Connect an account', 'feednetic' ),
			description: __(
				'Instagram Business/Creator or a Facebook Page.',
				'feednetic'
			),
			doneNode: ob.source_name ? (
				<span className="fn-guide__done-pill">
					<span className="fn-guide__done-dot" aria-hidden="true" />
					{ ob.source_name }
				</span>
			) : null,
			action: (
				<Button variant="primary" size="sm" onClick={ onConnect }>
					{ __( 'Connect account', 'feednetic' ) }
				</Button>
			),
		},
		{
			title: __( 'Create your first feed', 'feednetic' ),
			description: __(
				'Pick accounts, layout and style with a live preview.',
				'feednetic'
			),
			doneNode: null,
			action: (
				<Button
					variant="primary"
					size="sm"
					onClick={ onCreateFeed }
					disabled={ creating }
				>
					<Plus size={ 16 } aria-hidden="true" />
					{ creating
						? __( 'Creating…', 'feednetic' )
						: __( 'Create feed', 'feednetic' ) }
				</Button>
			),
		},
		{
			title: __( 'Add it to your site', 'feednetic' ),
			description: __(
				'Use the Feednetic block in the editor or paste the shortcode.',
				'feednetic'
			),
			doneNode: null,
			action: (
				<div className="fn-guide__step3">
					<div className="fn-guide__step3-actions">
						{ shortcodeFeed && (
							<CopyButton
								buttonVariant="secondary"
								text={ shortcodeFor( shortcodeFeed.id ) }
								label={ __( 'Copy shortcode', 'feednetic' ) }
							/>
						) }
						<a
							className="fn-link"
							href={ DOCS_URL }
							target="_blank"
							rel="noopener noreferrer"
						>
							{ __( 'How to add the block', 'feednetic' ) }
						</a>
					</div>
					<span className="fn-guide__hint">
						{ __(
							"We'll detect it once the page is viewed.",
							'feednetic'
						) }
					</span>
				</div>
			),
		},
	];

	return (
		<>
			<div className="fn-page-header">
				<div>
					<h1 className="fn-page-title">
						{ __( 'Welcome to Feednetic', 'feednetic' ) }
					</h1>
					<p className="fn-page-subtitle">
						{ __(
							'Get your first feed live in 3 steps.',
							'feednetic'
						) }
					</p>
				</div>
			</div>

			<section
				className="fn-guide"
				aria-label={ __( 'Setup guide', 'feednetic' ) }
			>
				<div className="fn-guide__head">
					<div className="fn-guide__head-row">
						<span className="fn-guide__head-title">
							{ __( 'Setup guide', 'feednetic' ) }
						</span>
						<span className="fn-guide__head-count">
							{ sprintf(
								/* translators: %d: number of completed setup steps (out of 3) */
								__( '%d of 3 completed', 'feednetic' ),
								completed
							) }
						</span>
					</div>
					<div
						className="fn-guide__bar"
						role="progressbar"
						aria-valuemin={ 0 }
						aria-valuemax={ 3 }
						aria-valuenow={ completed }
						aria-label={ __( 'Setup progress', 'feednetic' ) }
					>
						<div
							className="fn-guide__bar-fill"
							style={ { width: `${ ( completed / 3 ) * 100 }%` } }
						/>
					</div>
				</div>

				<ol className="fn-guide__steps">
					{ steps.map( ( step, i ) => {
						const stateIfNotDone =
							i === currentIndex ? 'current' : 'upcoming';
						const state = done[ i ] ? 'done' : stateIfNotDone;
						return (
							<li
								key={ step.title }
								className={ `fn-guide__step fn-guide__step--${ state }` }
								aria-current={
									state === 'current' ? 'step' : undefined
								}
							>
								<span
									className="fn-guide__marker"
									aria-hidden="true"
								>
									{ state === 'done' ? (
										<Check size={ 18 } />
									) : (
										i + 1
									) }
								</span>
								<div className="fn-guide__text">
									<span className="fn-guide__title">
										{ step.title }
									</span>
									<span className="fn-guide__desc">
										{ step.description }
									</span>
								</div>
								<div className="fn-guide__side">
									{ state === 'done' && step.doneNode }
									{ state === 'current' && step.action }
								</div>
							</li>
						);
					} ) }
				</ol>
			</section>

			<div className="fn-guide__below">
				<a
					className="fn-link fn-link--muted"
					href={ SETUP_GUIDE_URL }
					target="_blank"
					rel="noopener noreferrer"
				>
					{ __( 'Need help? View the setup guide', 'feednetic' ) }
					<ArrowRight size={ 14 } aria-hidden="true" />
				</a>
				<button
					type="button"
					className="fn-link fn-link--muted fn-link--button"
					onClick={ onSkip }
					disabled={ dismissing }
				>
					{ __( 'Skip guide', 'feednetic' ) }
				</button>
			</div>
		</>
	);
}

function AllSetCard( { onContinue }: { onContinue: () => void } ) {
	// Its own title: setup is over, so not the onboarding steps header.
	return (
		<>
			<div className="fn-page-header">
				<div>
					<h1 className="fn-page-title">
						{ __( 'Setup complete', 'feednetic' ) }
					</h1>
					<p className="fn-page-subtitle">
						{ __(
							'Feednetic is ready. Manage your feeds and accounts from the dashboard.',
							'feednetic'
						) }
					</p>
				</div>
			</div>
			<section className="fn-guide fn-guide--all-set" aria-live="polite">
				<span className="fn-guide__party" aria-hidden="true">
					<PartyPopper size={ 24 } />
				</span>
				<h2 className="fn-guide__all-set-title">
					{ __( "You're all set", 'feednetic' ) }
				</h2>
				<p className="fn-guide__all-set-text">
					{ __(
						'Your account is connected and your feed is live on your site.',
						'feednetic'
					) }
				</p>
				<Button variant="primary" onClick={ onContinue }>
					{ __( 'Go to dashboard', 'feednetic' ) }
				</Button>
			</section>
		</>
	);
}

// ── Shared list row (Your feeds + Accounts) ───────────────────────────────────

/** Leading visual (feed mosaic, account avatar) in both dashboard lists. */
const DASH_LEAD_SIZE = 40;

/**
 * One row of the "Your feeds" / "Accounts" lists. Both cards use it so rows
 * have identical metrics (dashboard.css: fixed height, lead 40px, title 20px +
 * meta 18px line boxes, trailing slot centred) and line up across the cards.
 * @param root0
 * @param root0.lead
 * @param root0.title
 * @param root0.meta
 * @param root0.trail
 */
function DashListRow( {
	lead,
	title,
	meta,
	trail,
}: {
	lead: JSX.Element;
	title: JSX.Element;
	meta: JSX.Element | null;
	trail?: JSX.Element | null;
} ) {
	return (
		<li className="fn-dlist__row">
			<span className="fn-dlist__lead">{ lead }</span>
			<div className="fn-dlist__main">
				{ title }
				{ meta }
			</div>
			{ trail && <span className="fn-dlist__trail">{ trail }</span> }
		</li>
	);
}

// ── Your feeds ────────────────────────────────────────────────────────────────

/**
 * Card title with the total, e.g. "Your feeds · 8" (no count when empty).
 * @param root0
 * @param root0.title
 * @param root0.total
 */
function CardTitle( { title, total }: { title: string; total: number } ) {
	return (
		<h2 className="fn-dcard__title" data-total={ total }>
			{ title }
			{ total > 0 && (
				<span className="fn-dcard__count">
					{ ' · ' }
					{ total }
				</span>
			) }
		</h2>
	);
}

interface FeedsCardProps {
	feeds: DashboardFeed[];
	total: number;
	creating: boolean;
	onNewFeed: () => void;
	onEditFeed: ( feedId: number ) => void;
	onViewFeeds: () => void;
}

function FeedsCard( {
	feeds,
	total,
	creating,
	onNewFeed,
	onEditFeed,
	onViewFeeds,
}: FeedsCardProps ) {
	return (
		<Card className="fn-dcard">
			<div className="fn-dcard__head">
				<CardTitle
					title={ __( 'Your feeds', 'feednetic' ) }
					total={ total }
				/>
				<button
					type="button"
					className="fn-link fn-link--button"
					onClick={ onNewFeed }
					disabled={ creating }
				>
					<Plus size={ 14 } aria-hidden="true" />
					{ __( 'New feed', 'feednetic' ) }
				</button>
			</div>

			{ feeds.length === 0 ? (
				<p className="fn-dcard__empty">
					{ __(
						'No feeds yet. Create one to show your posts on your site.',
						'feednetic'
					) }
				</p>
			) : (
				<ul className="fn-dlist">
					{ feeds.map( ( feed ) => (
						<DashListRow
							key={ feed.id }
							lead={
								<MiniMosaic
									thumbs={ feed.preview_thumbs }
									size={ DASH_LEAD_SIZE }
									alt=""
								/>
							}
							title={
								<button
									type="button"
									className="fn-dlist__name fn-dlist__name--link"
									onClick={ () => onEditFeed( feed.id ) }
								>
									<FeedName name={ feed.name } />
								</button>
							}
							meta={ <FeedMeta feed={ feed } /> }
							trail={
								<Pill
									variant={
										feed.status === 'publish'
											? 'published'
											: 'neutral'
									}
									dot
								>
									{ feed.status === 'publish'
										? __( 'Published', 'feednetic' )
										: __( 'Draft', 'feednetic' ) }
								</Pill>
							}
						/>
					) ) }
				</ul>
			) }

			{ feeds.length > 0 && (
				<button
					type="button"
					className="fn-link fn-link--button fn-dcard__footer"
					onClick={ onViewFeeds }
				>
					{ total > feeds.length
						? sprintf(
								/* translators: %d: total number of feeds */
								_n(
									'View all %d feed',
									'View all %d feeds',
									total,
									'feednetic'
								),
								total
							)
						: __( 'View all', 'feednetic' ) }
					<ArrowRight size={ 14 } aria-hidden="true" />
				</button>
			) }
		</Card>
	);
}

/**
 * Second line under the feed name: layout, placement/account context, last updated.
 * @param root0
 * @param root0.feed
 */
function FeedMeta( { feed }: { feed: DashboardFeed } ) {
	const parts: Array< string | JSX.Element > = [];

	const layoutLabel =
		feed.layout === 'carousel'
			? __( 'Carousel', 'feednetic' )
			: __( 'Grid', 'feednetic' );
	parts.push( layoutLabel );

	if ( feed.status === 'publish' && feed.placements.length > 0 ) {
		// UI_SPEC §4.2: placements as links ("Home · About"), new tab.
		const links = feed.placements.map( ( placement, i ) => (
			<Fragment key={ placement.post_id }>
				{ i > 0 && ' · ' }
				<a
					className="fn-dlist__page-link"
					href={ placement.url }
					target="_blank"
					rel="noopener noreferrer"
				>
					{ placement.title || __( '(no title)', 'feednetic' ) }
				</a>
			</Fragment>
		) );
		parts.push(
			createInterpolateElement(
				/* translators: %s: page or post title where the feed is embedded */
				sprintf( __( 'on %s', 'feednetic' ), '<links />' ),
				{ links: <>{ links }</> }
			)
		);
	} else if ( feed.in_templates ) {
		parts.push( __( 'In a site template', 'feednetic' ) );
	} else {
		if ( feed.source_count > 0 ) {
			parts.push(
				sprintf(
					/* translators: %d: number of accounts connected to a feed */
					_n(
						'%d account',
						'%d accounts',
						feed.source_count,
						'feednetic'
					),
					feed.source_count
				)
			);
		}
		if ( feed.updated_at ) {
			parts.push(
				sprintf(
					/* translators: %s: relative time, e.g. "12 min ago" */
					__( 'updated %s', 'feednetic' ),
					formatAgo( feed.updated_at )
				)
			);
		}
	}

	if ( parts.length === 0 ) {
		return null;
	}

	return (
		<span className="fn-dlist__sub">
			{ parts.map( ( part, i ) => (
				<Fragment key={ i }>
					{ i > 0 && ' · ' }
					{ part }
				</Fragment>
			) ) }
		</span>
	);
}

// ── Accounts ──────────────────────────────────────────────────────────────────

interface AccountsCardProps {
	accounts: DashboardAccount[];
	total: number;
	onConnect: () => void;
	onViewAccounts: () => void;
	onReconnect: ( network: string, sourceId?: number ) => void;
	onRetry: ( sourceId: number ) => void;
	retrying: boolean;
}

function AccountsCard( {
	accounts,
	total,
	onConnect,
	onViewAccounts,
	onReconnect,
	onRetry,
	retrying,
}: AccountsCardProps ) {
	return (
		<Card className="fn-dcard">
			<div className="fn-dcard__head">
				<CardTitle
					title={ __( 'Accounts', 'feednetic' ) }
					total={ total }
				/>
			</div>

			{ accounts.length === 0 ? (
				<>
					<p className="fn-dcard__empty">
						{ __( 'No accounts connected yet.', 'feednetic' ) }
					</p>
					<div className="fn-dcard__footer">
						<Button
							variant="primary"
							size="sm"
							onClick={ onConnect }
						>
							{ __( 'Connect account', 'feednetic' ) }
						</Button>
					</div>
				</>
			) : (
				<ul className="fn-dlist">
					{ accounts.map( ( account ) => (
						<DashListRow
							key={ account.id }
							lead={
								<Avatar
									src={ account.avatar_url }
									name={ account.name }
									size={ DASH_LEAD_SIZE }
									network={ account.platform }
								/>
							}
							title={
								<span className="fn-dlist__name">
									{ account.name }
								</span>
							}
							meta={
								<AccountHealth
									account={ account }
									onReconnect={ () =>
										onReconnect(
											account.network,
											account.id
										)
									}
									onRetry={ () => onRetry( account.id ) }
									retrying={ retrying }
								/>
							}
							trail={
								account.followers_delta_7d !== null &&
								account.followers_delta_7d > 0 &&
								account.ui_status === 'active' ? (
									<span className="fn-delta-pill">
										{ sprintf(
											/* translators: %s: number of new followers, e.g. +24 */
											__( '+%s this week', 'feednetic' ),
											compact(
												account.followers_delta_7d
											)
										) }
									</span>
								) : null
							}
						/>
					) ) }
				</ul>
			) }

			{ accounts.length > 0 && (
				<button
					type="button"
					className="fn-link fn-link--button fn-dcard__footer"
					onClick={ onViewAccounts }
				>
					{ total > accounts.length
						? sprintf(
								/* translators: %d: total number of connected accounts */
								_n(
									'Manage all %d account',
									'Manage all %d accounts',
									total,
									'feednetic'
								),
								total
							)
						: __( 'View all', 'feednetic' ) }
					<ArrowRight size={ 14 } aria-hidden="true" />
				</button>
			) }
		</Card>
	);
}

function AccountHealth( {
	account,
	onReconnect,
	onRetry,
	retrying,
}: {
	account: DashboardAccount;
	onReconnect: () => void;
	onRetry: () => void;
	retrying: boolean;
} ) {
	const {
		last_fetched_at: lastFetchedAt,
		days_until_expiry: daysUntilExpiry,
		followers_count: followersCount,
	} = account;
	const view = sourceStatus( account );

	const followersSuffix =
		followersCount !== null
			? ' · ' +
				sprintf(
					/* translators: %s: compact follower count */
					__( '%s followers', 'feednetic' ),
					compact( followersCount )
				)
			: '';

	// Active: say when it last synced; warn when access expires within 7 days.
	let detail = view.detail;
	if ( view.status === 'active' ) {
		if (
			daysUntilExpiry !== null &&
			daysUntilExpiry > 0 &&
			daysUntilExpiry <= 7
		) {
			detail = sprintf(
				/* translators: %d: days remaining before access expires */
				_n(
					'access expires in %d day',
					'access expires in %d days',
					daysUntilExpiry,
					'feednetic'
				),
				daysUntilExpiry
			);
		} else if ( lastFetchedAt ) {
			detail = sprintf(
				/* translators: %s: relative time, e.g. "12 min ago" */
				__( 'synced %s', 'feednetic' ),
				formatAgo( lastFetchedAt )
			);
		}
	}

	return (
		<span
			className="fn-dlist__sub fn-account-health"
			data-status={ view.status }
		>
			<span
				className={ `fn-health-dot fn-health-dot--${ view.tone }` }
				aria-hidden="true"
			/>
			<span className="fn-account-health__label">{ view.label }</span>
			{ detail && <>{ ' · ' + detail }</> }
			{ view.action && (
				<>
					{ ' · ' }
					<button
						type="button"
						className="fn-health-reconnect"
						onClick={
							view.action === 'retry' ? onRetry : onReconnect
						}
						disabled={ view.action === 'retry' && retrying }
					>
						{ view.actionLabel }
					</button>
				</>
			) }
			{ followersSuffix }
		</span>
	);
}

// ── Top posts ─────────────────────────────────────────────────────────────────

function TopPosts( { posts }: { posts: DashboardTopPost[] } ) {
	return (
		<Card className="fn-dcard fn-dcard--top">
			<div className="fn-dcard__head">
				<h2 className="fn-dcard__title">
					{ __( 'Top posts this month', 'feednetic' ) }
				</h2>
			</div>
			<ul className="fn-top-posts">
				{ posts.map( ( post ) => (
					<li key={ post.id } className="fn-top-posts__item">
						<a
							className="fn-top-posts__link"
							href={ post.permalink }
							target="_blank"
							rel="noopener noreferrer"
							aria-label={
								post.caption
									? sprintf(
											/* translators: %s: post caption */
											__(
												'Open post: %s (opens in a new tab)',
												'feednetic'
											),
											post.caption
										)
									: __(
											'Open post (opens in a new tab)',
											'feednetic'
										)
							}
						>
							<span className="fn-top-posts__thumb">
								{ post.thumbnail ? (
									<img
										src={ post.thumbnail }
										alt=""
										loading="lazy"
										decoding="async"
									/>
								) : (
									<span
										className="fn-top-posts__placeholder"
										aria-hidden="true"
									>
										<ImageIcon size={ 24 } />
									</span>
								) }
							</span>
							<span className="fn-top-posts__counts">
								{ post.likes !== null && (
									<span
										className="fn-top-posts__count"
										title={ __( 'Likes', 'feednetic' ) }
									>
										<Heart size={ 14 } aria-hidden="true" />
										{ post.likes.toLocaleString() }
									</span>
								) }
								{ post.comments !== null && (
									<span
										className="fn-top-posts__count"
										title={ __( 'Comments', 'feednetic' ) }
									>
										<MessageCircle
											size={ 14 }
											aria-hidden="true"
										/>
										{ post.comments.toLocaleString() }
									</span>
								) }
							</span>
						</a>
					</li>
				) ) }
			</ul>
		</Card>
	);
}

// ── Footer ────────────────────────────────────────────────────────────────────

function SyncFooter( { sync }: { sync: Dashboard[ 'sync' ] } ) {
	if ( ! sync.last_sync_at && sync.posts_total === 0 ) {
		return null;
	}

	const lastSyncPart = sync.last_sync_at
		? sprintf(
				/* translators: %s: relative time, e.g. "12 min ago" */
				__( 'Last sync %s', 'feednetic' ),
				formatAgo( sync.last_sync_at )
			)
		: __( 'Not synced yet', 'feednetic' );
	const parts: string[] = [ lastSyncPart ];
	if ( sync.next_sync_at ) {
		parts.push(
			sprintf(
				/* translators: %s: relative time, e.g. "in 18 min", "in 3 h" */
				__( 'Next sync %s', 'feednetic' ),
				formatIn( sync.next_sync_at )
			)
		);
	}
	parts.push(
		sprintf(
			/* translators: %s: number of posts */
			_n( '%s post', '%s posts', sync.posts_total, 'feednetic' ),
			sync.posts_total.toLocaleString()
		)
	);
	parts.push(
		sprintf(
			/* translators: %s: size, e.g. "38 MB" */
			__( '%s of images', 'feednetic' ),
			formatMegabytes( sync.media_bytes )
		)
	);

	return (
		<p className="fn-dash__footer">
			<RefreshCw size={ 14 } aria-hidden="true" />
			{ parts.join( ' · ' ) }
		</p>
	);
}
