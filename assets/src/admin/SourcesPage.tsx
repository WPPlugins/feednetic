import { useState } from '@wordpress/element';
import { __, _n } from '@wordpress/i18n';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
	RefreshCw,
	Link2Off,
	Clock,
	LayoutGrid,
	Link,
	Trash2,
} from 'lucide-react';
import { getSources, deleteSource, refreshSource } from './api';
import {
	Avatar,
	ConfirmDialog,
	EmptyState,
	IconButton,
	KebabMenu,
	Pill,
	SkeletonRows,
	Tooltip,
	useToast,
} from './components';
import { reconnectOf } from './reconnectTarget';
import { ConnectModal } from './ConnectModal';
import { sourceStatus } from './sourceStatus';
import { accountHandle } from './handle';
import { formatAgo, formatIn, parseUtc } from './time';
import { feedDisplayName } from './feedName';
import type { Source } from './types';

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * "Never" or the shared relative time ("12 min ago", "3 h ago", "1 day ago").
 * @param iso
 */
function relativeTime( iso: string | null ): string {
	return iso ? formatAgo( iso ) : __( 'Never', 'feednetic' );
}

/**
 * sprintf shim — replaces %d / %s with positional args.
 * @param {string}             fmt
 * @param {...(string|number)} args
 */
function sprintf( fmt: string, ...args: ( string | number )[] ): string {
	let i = 0;
	return fmt.replace( /%[ds]/g, () => String( args[ i++ ] ?? '' ) );
}

/**
 * Minutes until a future unix timestamp.
 * @param ts
 */

// ── Component ─────────────────────────────────────────────────────────────────

type ConnectTarget = { network?: string; sourceId?: number } | null;

type SourcesPageProps = {
	onViewPosts: ( sourceId: number ) => void;
};

export function SourcesPage( { onViewPosts }: SourcesPageProps ) {
	const [ connectTarget, setConnectTarget ] =
		useState< ConnectTarget >( null );
	const [ removing, setRemoving ] = useState< Source | null >( null );
	const qc = useQueryClient();
	const { addToast } = useToast();

	const { data: sources = [], isLoading } = useQuery< Source[] >( {
		queryKey: [ 'sources' ],
		queryFn: getSources,
	} );

	const deleteMut = useMutation( {
		mutationFn: ( id: number ) => deleteSource( id ),
		onSuccess: ( _, id ) => {
			qc.invalidateQueries( { queryKey: [ 'sources' ] } );
			const name = sources.find( ( s ) => s.id === id )?.name ?? '';
			addToast(
				sprintf(
					/* translators: %s: account name */
					__( '%s removed', 'feednetic' ),
					name
				),
				'success'
			);
		},
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	const refreshMut = useMutation( {
		mutationFn: ( id: number ) => refreshSource( id ),
		onSuccess: () => {
			qc.invalidateQueries( { queryKey: [ 'sources' ] } );
			addToast( __( 'Refresh scheduled', 'feednetic' ), 'success' );
		},
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	if ( isLoading ) {
		return (
			<div className="fn-page">
				<div className="fn-page-header">
					<div>
						<h1 className="fn-page-title">
							{ __( 'Connected Accounts', 'feednetic' ) }
						</h1>
						<p className="fn-page-subtitle">
							{ __(
								'Instagram and Facebook accounts your feeds pull posts from.',
								'feednetic'
							) }
						</p>
					</div>
					<button className="fn-btn fn-btn--primary" disabled>
						{ __( '+ Connect account', 'feednetic' ) }
					</button>
				</div>
				<div className="fn-table-wrap">
					<table className="fn-table">
						<thead>
							<tr>
								<th>{ __( 'Account', 'feednetic' ) }</th>
								<th>{ __( 'Posts', 'feednetic' ) }</th>
								<th>{ __( 'Feeds', 'feednetic' ) }</th>
								<th>{ __( 'Last sync', 'feednetic' ) }</th>
								<th>{ __( 'Status', 'feednetic' ) }</th>
								<th></th>
							</tr>
						</thead>
						<tbody>
							<SkeletonRows cols={ 6 } rows={ 3 } />
						</tbody>
					</table>
				</div>
			</div>
		);
	}

	if ( sources.length === 0 ) {
		return (
			<div className="fn-page">
				<div className="fn-page-header">
					<div>
						<h1 className="fn-page-title">
							{ __( 'Connected Accounts', 'feednetic' ) }
						</h1>
						<p className="fn-page-subtitle">
							{ __(
								'Instagram and Facebook accounts your feeds pull posts from.',
								'feednetic'
							) }
						</p>
					</div>
					<button
						className="fn-btn fn-btn--primary"
						onClick={ () => setConnectTarget( {} ) }
					>
						{ __( '+ Connect account', 'feednetic' ) }
					</button>
				</div>
				<EmptyState
					title={ __( 'Connect your first account', 'feednetic' ) }
					description={ __(
						'Instagram and Facebook accounts your feeds pull posts from.',
						'feednetic'
					) }
				/>
				{ connectTarget !== null && (
					<ConnectModal
						defaultNetwork={ connectTarget.network }
						reconnect={ reconnectOf( connectTarget ) }
						onClose={ () => setConnectTarget( null ) }
						onConnected={ () => {
							setConnectTarget( null );
							qc.invalidateQueries( { queryKey: [ 'sources' ] } );
						} }
					/>
				) }
			</div>
		);
	}

	// Footer: the earliest next run of the accounts' scheduled sync jobs only
	// (no retry times, no one-off "Sync now" runs).
	const nextFetchTs =
		sources
			.map( ( s ) => s.next_sync_at ?? null )
			.filter( ( t ): t is number => t !== null && t > Date.now() / 1000 )
			.sort( ( a, b ) => a - b )[ 0 ] ?? null;

	return (
		<div className="fn-page">
			<div className="fn-page-header">
				<div>
					<h1 className="fn-page-title">
						{ __( 'Connected Accounts', 'feednetic' ) }
					</h1>
					<p className="fn-page-subtitle">
						{ __(
							'Instagram and Facebook accounts your feeds pull posts from.',
							'feednetic'
						) }
					</p>
				</div>
				<button
					className="fn-btn fn-btn--primary"
					onClick={ () => setConnectTarget( {} ) }
				>
					{ __( '+ Connect account', 'feednetic' ) }
				</button>
			</div>

			<div className="fn-table-wrap">
				<table className="fn-table fn-sources-table">
					<thead>
						<tr>
							<th>{ __( 'Account', 'feednetic' ) }</th>
							<th className="fn-col-num">
								{ __( 'Posts', 'feednetic' ) }
							</th>
							<th>{ __( 'Feeds', 'feednetic' ) }</th>
							<th>{ __( 'Last sync', 'feednetic' ) }</th>
							<th>{ __( 'Status', 'feednetic' ) }</th>
							<th className="fn-col-actions"></th>
						</tr>
					</thead>
					<tbody>
						{ sources.map( ( source ) => (
							<SourceRow
								key={ source.id }
								source={ source }
								onRefresh={ () =>
									refreshMut.mutate( source.id )
								}
								refreshPending={ refreshMut.isPending }
								onReconnect={ () =>
									setConnectTarget( {
										network: source.network,
										sourceId: source.id,
									} )
								}
								onViewPosts={ () => onViewPosts( source.id ) }
								onRemove={ () => setRemoving( source ) }
							/>
						) ) }
					</tbody>
				</table>
				<div className="fn-table-footer">
					<span>
						{ sprintf(
							/* translators: %d: number of connected accounts */
							_n(
								'%d account',
								'%d accounts',
								sources.length,
								'feednetic'
							),
							sources.length
						) }
						{ nextFetchTs !== null && (
							<>
								{ ' · ' }
								{ sprintf(
									/* translators: %s: relative time, e.g. "in 12 min", "in 3 h" */
									__( 'Next sync %s', 'feednetic' ),
									formatIn( nextFetchTs )
								) }
							</>
						) }
					</span>
				</div>
			</div>

			{ /* Mobile card list — hidden above 781px via CSS */ }
			<div className="fn-source-card-list">
				{ sources.map( ( source ) => (
					<SourceCard
						key={ source.id }
						source={ source }
						onRefresh={ () => refreshMut.mutate( source.id ) }
						refreshPending={ refreshMut.isPending }
						onReconnect={ () =>
							setConnectTarget( {
								network: source.network,
								sourceId: source.id,
							} )
						}
						onViewPosts={ () => onViewPosts( source.id ) }
						onRemove={ () => setRemoving( source ) }
					/>
				) ) }
				<div className="fn-table-footer">
					<span>
						{ sprintf(
							/* translators: %d: number of connected accounts */
							_n(
								'%d account',
								'%d accounts',
								sources.length,
								'feednetic'
							),
							sources.length
						) }
						{ nextFetchTs !== null && (
							<>
								{ ' · ' }
								{ sprintf(
									/* translators: %s: relative time, e.g. "in 12 min", "in 3 h" */
									__( 'Next sync %s', 'feednetic' ),
									formatIn( nextFetchTs )
								) }
							</>
						) }
					</span>
				</div>
			</div>

			{ removing !== null && (
				<ConfirmDialog
					open={ true }
					title={ sprintf(
						/* translators: %s: account name */
						__( 'Remove %s?', 'feednetic' ),
						removing.name
					) }
					message={
						removing.feeds.length > 0
							? sprintf(
									/* translators: %s: feed names list */
									__(
										"It's used in %s. Its posts will disappear from those feeds.",
										'feednetic'
									),
									removing.feeds
										.map( ( f ) =>
											feedDisplayName( f.name )
										)
										.join( ', ' )
								)
							: __(
									'This account has no feeds attached to it.',
									'feednetic'
								)
					}
					confirmLabel={ __( 'Remove', 'feednetic' ) }
					onConfirm={ () => {
						deleteMut.mutate( removing.id );
						setRemoving( null );
					} }
					onCancel={ () => setRemoving( null ) }
				/>
			) }

			{ connectTarget !== null && (
				<ConnectModal
					defaultNetwork={ connectTarget.network }
					reconnect={ reconnectOf( connectTarget ) }
					onClose={ () => setConnectTarget( null ) }
					onConnected={ () => {
						setConnectTarget( null );
						qc.invalidateQueries( { queryKey: [ 'sources' ] } );
						addToast(
							__( 'Account connected', 'feednetic' ),
							'success'
						);
					} }
				/>
			) }
		</div>
	);
}

/**
 * ⋯ menu for an account row. It never repeats the action shown inline
 * (StatusAction): problem rows (Reconnect / Retry now inline) get only
 * "View posts" and "Remove"; other rows (refresh icon inline) also get
 * "Reconnect", to re-authorise or switch the login.
 * @param source
 * @param handlers
 * @param handlers.onViewPosts
 * @param handlers.onReconnect
 * @param handlers.onRemove
 */
function rowMenuItems(
	source: Source,
	handlers: {
		onViewPosts: () => void;
		onReconnect: () => void;
		onRemove: () => void;
	}
) {
	const hasInlineAction = sourceStatus( source ).action !== null;
	return [
		{
			label: __( 'View posts', 'feednetic' ),
			icon: <LayoutGrid size={ 14 } />,
			onClick: handlers.onViewPosts,
		},
		...( hasInlineAction
			? []
			: [
					{
						label: __( 'Reconnect', 'feednetic' ),
						icon: <Link size={ 14 } />,
						onClick: handlers.onReconnect,
					},
				] ),
		{
			label: __( 'Remove', 'feednetic' ),
			icon: <Trash2 size={ 14 } />,
			danger: true,
			onClick: handlers.onRemove,
		},
	];
}

// ── Source table row ──────────────────────────────────────────────────────────

type RowProps = {
	source: Source;
	onRefresh: () => void;
	refreshPending: boolean;
	onReconnect: () => void;
	onViewPosts: () => void;
	onRemove: () => void;
};

/**
 * "Last sync" hover: this account's own next scheduled sync, and the exact
 * time of the last one.
 * @param source
 */
function syncTooltip( source: Source ): string {
	const lines: string[] = [];
	const next = source.next_sync_at ?? null;
	lines.push(
		next !== null && next > Date.now() / 1000
			? sprintf(
					/* translators: %s: relative time, e.g. "in 58 min" */
					__( 'Next sync %s', 'feednetic' ),
					formatIn( next )
				)
			: __( 'No sync scheduled', 'feednetic' )
	);
	if ( source.last_fetched_at ) {
		lines.push(
			sprintf(
				/* translators: %s: date and time of the last sync */
				__( 'Last sync: %s', 'feednetic' ),
				parseUtc( source.last_fetched_at ).toLocaleString()
			)
		);
	}
	return lines.join( ' · ' );
}

function SourceRow( {
	source,
	onRefresh,
	refreshPending,
	onReconnect,
	onViewPosts,
	onRemove,
}: RowProps ) {
	const isExpired = source.ui_status === 'expired';

	const kebabItems = rowMenuItems( source, {
		onViewPosts,
		onReconnect,
		onRemove,
	} );

	const lastSyncContent = isExpired ? (
		<span className="fn-last-sync fn-last-sync--expired">
			<Link2Off size={ 14 } aria-hidden />{ ' ' }
			{ relativeTime( source.last_fetched_at ) }
		</span>
	) : (
		<Tooltip content={ syncTooltip( source ) }>
			<span className="fn-last-sync" tabIndex={ 0 }>
				<Clock size={ 14 } aria-hidden />{ ' ' }
				{ relativeTime( source.last_fetched_at ) }
			</span>
		</Tooltip>
	);

	return (
		<tr>
			{ /* Account & handle */ }
			<td>
				<div className="fn-source-account">
					<Avatar
						src={ source.avatar_url }
						name={ source.name }
						network={ source.platform }
					/>
					<div className="fn-source-info">
						<span className="fn-source-name">
							{ source.profile_url ? (
								<a
									href={ source.profile_url }
									target="_blank"
									rel="noopener noreferrer"
								>
									{ source.name }
								</a>
							) : (
								source.name
							) }
						</span>
						{ accountHandle( source ) && (
							<span className="fn-source-handle">
								{ accountHandle( source ) }
							</span>
						) }
					</div>
				</div>
			</td>

			{ /* Posts count */ }
			<td className="fn-col-num">
				{ source.posts_count.toLocaleString() }
			</td>

			{ /* Feed usage */ }
			<td>
				{ source.feeds.length === 0 ? (
					<span className="fn-text-subtle">—</span>
				) : (
					<Tooltip
						content={
							<ul className="fn-tooltip__list">
								{ source.feeds.map( ( f ) => (
									<li key={ f.id }>
										{ feedDisplayName( f.name ) }
									</li>
								) ) }
							</ul>
						}
					>
						<span className="fn-feed-count">
							{ sprintf(
								/* translators: %d: number of feeds using this account */
								_n(
									'%d feed',
									'%d feeds',
									source.feeds.length,
									'feednetic'
								),
								source.feeds.length
							) }
						</span>
					</Tooltip>
				) }
			</td>

			{ /* Last sync */ }
			<td>{ lastSyncContent }</td>

			{ /* Status pill */ }
			<td>
				<StatusPill source={ source } />
			</td>

			{ /* Actions */ }
			<td className="fn-col-actions">
				<div className="fn-row-actions">
					<StatusAction
						source={ source }
						onRefresh={ onRefresh }
						refreshPending={ refreshPending }
						onReconnect={ onReconnect }
					/>
					<KebabMenu
						items={ kebabItems }
						label={ __( 'More actions', 'feednetic' ) }
					/>
				</div>
			</td>
		</tr>
	);
}

// ── Status pill ───────────────────────────────────────────────────────────────

function StatusPill( { source }: { source: Source } ) {
	const view = sourceStatus( source );
	const pill = (
		<Pill variant={ view.variant } dot>
			{ view.label }
		</Pill>
	);

	if ( view.detail ) {
		return (
			<div className="fn-status-cell" data-status={ view.status }>
				{ pill }
				<span className="fn-pill-sub">{ view.detail }</span>
			</div>
		);
	}

	if ( view.status === 'sync_issue' && source.last_error ) {
		return (
			<span className="fn-status-cell" data-status={ view.status }>
				<Tooltip content={ source.last_error }>{ pill }</Tooltip>
			</span>
		);
	}

	return (
		<span className="fn-status-cell" data-status={ view.status }>
			{ pill }
		</span>
	);
}

/**
 * Row action from the shared status mapping: Reconnect (disconnected), Retry now
 * (sync issue), otherwise the refresh icon (disabled while a retry is scheduled).
 * @param root0
 * @param root0.source
 * @param root0.onRefresh
 * @param root0.refreshPending
 * @param root0.onReconnect
 * @param root0.className
 */
function StatusAction( {
	source,
	onRefresh,
	refreshPending,
	onReconnect,
	className = '',
}: {
	source: Source;
	onRefresh: () => void;
	refreshPending: boolean;
	onReconnect: () => void;
	className?: string;
} ) {
	const view = sourceStatus( source );
	if ( view.action === 'reconnect' ) {
		return (
			<button
				className={ `fn-btn fn-btn--sm fn-btn--primary${
					className ? ' ' + className : ''
				}` }
				onClick={ onReconnect }
			>
				{ view.actionLabel }
			</button>
		);
	}
	if ( view.action === 'retry' ) {
		return (
			<button
				className="fn-btn fn-btn--sm fn-btn--secondary"
				onClick={ onRefresh }
				disabled={ refreshPending }
			>
				{ view.actionLabel }
			</button>
		);
	}
	const isRetrying = view.status === 'retrying';
	return (
		<IconButton
			label={
				isRetrying
					? __( "Waiting for the network's rate limit", 'feednetic' )
					: __( 'Refresh now', 'feednetic' )
			}
			onClick={ onRefresh }
			disabled={ isRetrying || refreshPending }
		>
			<RefreshCw size={ 16 } />
		</IconButton>
	);
}

// ── Source mobile card ────────────────────────────────────────────────────────

type CardProps = {
	source: Source;
	onRefresh: () => void;
	refreshPending: boolean;
	onReconnect: () => void;
	onViewPosts: () => void;
	onRemove: () => void;
};

function SourceCard( {
	source,
	onRefresh,
	refreshPending,
	onReconnect,
	onViewPosts,
	onRemove,
}: CardProps ) {
	const isExpired = source.ui_status === 'expired';

	const kebabItems = rowMenuItems( source, {
		onViewPosts,
		onReconnect,
		onRemove,
	} );

	const lastSyncContent = isExpired ? (
		<span className="fn-last-sync fn-last-sync--expired">
			<Link2Off size={ 14 } aria-hidden />{ ' ' }
			{ relativeTime( source.last_fetched_at ) }
		</span>
	) : (
		<Tooltip content={ syncTooltip( source ) }>
			<span className="fn-last-sync" tabIndex={ 0 }>
				<Clock size={ 14 } aria-hidden />{ ' ' }
				{ relativeTime( source.last_fetched_at ) }
			</span>
		</Tooltip>
	);

	return (
		<div
			className={ `fn-source-card${
				isExpired ? ' fn-source-card--expired' : ''
			}` }
		>
			<div className="fn-source-card__header">
				<Avatar
					src={ source.avatar_url }
					name={ source.name }
					network={ source.platform }
				/>
				<div className="fn-source-info">
					<span className="fn-source-name">
						{ source.profile_url ? (
							<a
								href={ source.profile_url }
								target="_blank"
								rel="noopener noreferrer"
							>
								{ source.name }
							</a>
						) : (
							source.name
						) }
					</span>
					{ accountHandle( source ) && (
						<span className="fn-source-handle">
							{ accountHandle( source ) }
						</span>
					) }
				</div>
				<KebabMenu
					items={ kebabItems }
					label={ __( 'More actions', 'feednetic' ) }
				/>
			</div>
			<div className="fn-source-card__meta">
				<StatusPill source={ source } />
				<span className="fn-source-card__sep" aria-hidden>
					·
				</span>
				{ lastSyncContent }
			</div>
			<div className="fn-source-card__actions">
				<StatusAction
					source={ source }
					onRefresh={ onRefresh }
					refreshPending={ refreshPending }
					onReconnect={ onReconnect }
					className="fn-source-card__reconnect"
				/>
			</div>
		</div>
	);
}
