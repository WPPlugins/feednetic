import { useEffect, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	keepPreviousData,
	useQuery,
	useMutation,
	useQueryClient,
} from '@tanstack/react-query';
import {
	ChevronLeft,
	ChevronRight,
	Copy,
	Pencil,
	Trash2,
	Globe,
} from 'lucide-react';
import {
	getFeedsPage,
	getSources,
	type FeedStatusFilter,
	deleteFeed,
	duplicateFeed,
	publishFeed,
} from './api';
import {
	ConfirmDialog,
	CopyButton,
	EmptyState,
	FilterTabs,
	KebabMenu,
	ListToolbar,
	NoMatches,
	SearchField,
	MiniMosaic,
	Pill,
	SkeletonRows,
	Tooltip,
	useToast,
} from './components';
import { formatAgo, parseUtc } from './time';
import { feedDisplayName } from './feedName';
import { FeedName } from './components/FeedName';
import { feedMenuItems, feedsHeaderActions, type Notify } from './registry';
import type { KebabMenuItem } from './components/KebabMenu';
import type { Feed, Source } from './types';

const FEEDS_PER_PAGE = 20;

// ── Helpers ───────────────────────────────────────────────────────────────────

function relativeTime( iso: string | null ): string {
	return iso ? formatAgo( iso ) : __( 'Never', 'feednetic' );
}

function deleteMessage( feed: Feed ): string {
	const placements = feed.placements ?? [];
	if ( placements.length === 0 ) {
		return __( "It isn't placed on any page yet.", 'feednetic' );
	}
	const titles = placements.map( ( p ) => p.title );
	const joined =
		titles.length === 1
			? titles[ 0 ]
			: titles.slice( 0, -1 ).join( ', ' ) +
				' ' +
				__( 'and', 'feednetic' ) +
				' ' +
				titles[ titles.length - 1 ];
	return sprintf(
		/* translators: %s: comma-separated list of page titles */
		__( "It's on %s. Those pages will show nothing.", 'feednetic' ),
		joined
	);
}

function feedMeta( feed: Feed ): string {
	const layout =
		feed.settings?.layout === 'carousel'
			? __( 'Carousel', 'feednetic' )
			: __( 'Grid', 'feednetic' );
	const count = feed.source_count ?? 0;
	const accts = sprintf(
		/* translators: %d: number of connected accounts */
		_n( '%d account', '%d accounts', count, 'feednetic' ),
		count
	);
	return `${ layout } · ${ accts }`;
}

// ── Page ──────────────────────────────────────────────────────────────────────

type Props = {
	onEdit: ( feedId: number ) => void;
};

export function FeedsPage( { onEdit }: Props ) {
	const [ confirming, setConfirming ] = useState< Feed | null >( null );
	const qc = useQueryClient();
	const { addToast } = useToast();

	const notify: Notify = ( message, type = 'success' ) =>
		addToast( message, type );

	const { data: sources = [], isLoading: srcLoading } = useQuery< Source[] >(
		{
			queryKey: [ 'sources' ],
			queryFn: getSources,
		}
	);
	// No connected account (once known): "+ New feed" and add-on header
	// actions are unavailable until one exists.
	const noAccount = ! srcLoading && sources.length === 0;
	const noAccountTip = noAccount
		? __( 'Connect an account first', 'feednetic' )
		: '';

	const [ page, setPage ] = useState( 1 );
	const [ searchInput, setSearchInput ] = useState( '' );
	const [ search, setSearch ] = useState( '' );
	const [ status, setStatus ] = useState< FeedStatusFilter >( 'all' );

	// Debounce typing; a new search starts again at page 1.
	useEffect( () => {
		const next = searchInput.trim();
		if ( next === search ) {
			return; // Mount or whitespace-only edit: keep the current page.
		}
		const t = window.setTimeout( () => {
			setSearch( next );
			setPage( 1 );
		}, 250 );
		return () => window.clearTimeout( t );
	}, [ searchInput, search ] );

	const { data: feedsPage, isLoading: feedsLoading } = useQuery( {
		queryKey: [ 'feeds', 'list', page, search, status ],
		queryFn: () => getFeedsPage( page, FEEDS_PER_PAGE, search, status ),
		placeholderData: keepPreviousData,
	} );
	const feeds: Feed[] = feedsPage?.items ?? [];
	const totalFeeds = feedsPage?.total ?? 0;
	const totalPages = feedsPage?.totalPages ?? 1;
	const counts = feedsPage?.counts ?? { all: 0, publish: 0, draft: 0 };

	/** Clear button and Escape: empty the search at once (no debounce). */
	const clearSearch = () => {
		setSearchInput( '' );
		setSearch( '' );
		setPage( 1 );
	};

	// Deleting the last feed of the last page: step back a page.
	useEffect( () => {
		if ( feedsPage && page > totalPages ) {
			setPage( totalPages );
		}
	}, [ feedsPage, page, totalPages ] );

	const deleteMut = useMutation( {
		mutationFn: ( id: number ) => deleteFeed( id ),
		onSuccess: ( _, id ) => {
			const name = feedDisplayName(
				feeds.find( ( f ) => f.id === id )?.name
			);
			qc.invalidateQueries( { queryKey: [ 'feeds' ] } );
			addToast(
				sprintf(
					/* translators: %s: feed name */
					__( '"%s" deleted', 'feednetic' ),
					name
				),
				'success'
			);
		},
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	const duplicateMut = useMutation( {
		mutationFn: ( id: number ) => duplicateFeed( id ),
		onSuccess: ( feed ) => {
			qc.invalidateQueries( { queryKey: [ 'feeds' ] } );
			addToast(
				sprintf(
					/* translators: %s: feed name */
					__( '"%s" created as draft', 'feednetic' ),
					feedDisplayName( feed.name )
				),
				'success'
			);
		},
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	const publishMut = useMutation( {
		mutationFn: ( id: number ) => publishFeed( id ),
		onSuccess: ( feed ) => {
			qc.invalidateQueries( { queryKey: [ 'feeds' ] } );
			addToast(
				sprintf(
					/* translators: %s: feed name */
					__( '"%s" published', 'feednetic' ),
					feedDisplayName( feed.name )
				),
				'success'
			);
		},
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	const isLoading = srcLoading || feedsLoading;

	const header = (
		<div className="fn-page-header">
			<div>
				<h1 className="fn-page-title">
					{ __( 'Feeds', 'feednetic' ) }
				</h1>
				<p className="fn-page-subtitle">
					{ __(
						'Create feeds and place them anywhere on your site.',
						'feednetic'
					) }
				</p>
			</div>
			<div className="fn-page-header__actions">
				{ /* Header actions need an account. Without one they are
				     aria-disabled (still focusable, so the tooltip can explain
				     why) and do nothing. Add-ons (e.g. Pro) can add actions
				     before "+ New feed" through the registry. */ }
				{ feedsHeaderActions().map( ( { id, component: Action } ) => (
					<Tooltip key={ id } content={ noAccountTip }>
						<Action
							disabled={ noAccount }
							onEdit={ ( feedId: number ) => onEdit( feedId ) }
							refresh={ () =>
								qc.invalidateQueries( {
									queryKey: [ 'feeds' ],
								} )
							}
							notify={ notify }
						/>
					</Tooltip>
				) ) }
				<Tooltip content={ noAccountTip }>
					<button
						type="button"
						className="fn-btn fn-btn--primary"
						aria-disabled={ noAccount || undefined }
						onClick={ () =>
							noAccount ? undefined : onEdit( null )
						}
						disabled={ isLoading }
					>
						{ __( '+ New feed', 'feednetic' ) }
					</button>
				</Tooltip>
			</div>
		</div>
	);

	if ( isLoading ) {
		return (
			<div className="fn-page fn-page--feeds">
				{ header }
				<div className="fn-list-card">
					<table className="fn-table fn-feeds-table">
						<thead>
							<tr>
								<th>{ __( 'Feed', 'feednetic' ) }</th>
								<th className="fn-feed-col-updated">
									{ __( 'Updated', 'feednetic' ) }
								</th>
								<th className="fn-feed-col-status">
									{ __( 'Status', 'feednetic' ) }
								</th>
								<th className="fn-col-actions" />
							</tr>
						</thead>
						<tbody>
							<SkeletonRows cols={ 4 } rows={ 3 } />
						</tbody>
					</table>
				</div>
			</div>
		);
	}

	const noFeedsAtAll = counts.all === 0;

	if ( sources.length === 0 && noFeedsAtAll ) {
		return (
			<div className="fn-page fn-page--feeds">
				{ header }
				<EmptyState
					title={ __( 'Connect an account first', 'feednetic' ) }
					description={ __(
						'You need at least one connected Instagram or Facebook account before you can create a feed.',
						'feednetic'
					) }
				/>
			</div>
		);
	}

	if ( noFeedsAtAll ) {
		return (
			<div className="fn-page fn-page--feeds">
				{ header }
				<EmptyState
					title={ __( 'Create your first feed', 'feednetic' ) }
					description={ __(
						'Combine one or more accounts, choose a layout, and place the feed anywhere on your site.',
						'feednetic'
					) }
				/>
			</div>
		);
	}

	// "8 feeds", or "3 of 8 feeds" when the search or a status tab narrows the list.
	const footerLabel =
		totalFeeds < counts.all
			? sprintf(
					/* translators: 1: feeds shown, 2: all feeds */
					_n(
						'%1$d of %2$d feed',
						'%1$d of %2$d feeds',
						counts.all,
						'feednetic'
					),
					totalFeeds,
					counts.all
				)
			: sprintf(
					/* translators: %d: number of feeds */
					_n( '%d feed', '%d feeds', totalFeeds, 'feednetic' ),
					totalFeeds
				);

	const pager =
		totalPages > 1 ? (
			<nav
				className="fn-pager"
				aria-label={ __( 'Feeds pages', 'feednetic' ) }
			>
				<button
					type="button"
					className="fn-btn fn-btn--secondary fn-btn--sm"
					onClick={ () => setPage( ( p ) => Math.max( 1, p - 1 ) ) }
					disabled={ page <= 1 }
					aria-label={ __( 'Previous page', 'feednetic' ) }
				>
					<ChevronLeft size={ 14 } aria-hidden="true" />
				</button>
				<span className="fn-pager__status">
					{ sprintf(
						/* translators: 1: current page, 2: number of pages */
						__( 'Page %1$d of %2$d', 'feednetic' ),
						page,
						totalPages
					) }
				</span>
				<button
					type="button"
					className="fn-btn fn-btn--secondary fn-btn--sm"
					onClick={ () =>
						setPage( ( p ) => Math.min( totalPages, p + 1 ) )
					}
					disabled={ page >= totalPages }
					aria-label={ __( 'Next page', 'feednetic' ) }
				>
					<ChevronRight size={ 14 } aria-hidden="true" />
				</button>
			</nav>
		) : null;

	const toolbar = (
		<ListToolbar
			start={
				<FilterTabs< FeedStatusFilter >
					label={ __( 'Filter feeds by status', 'feednetic' ) }
					active={ status }
					onChange={ ( next ) => {
						setStatus( next );
						setPage( 1 );
					} }
					tabs={ [
						{
							id: 'all',
							label: __( 'All', 'feednetic' ),
							count: counts.all,
						},
						{
							id: 'publish',
							label: __( 'Published', 'feednetic' ),
							count: counts.publish,
						},
						{
							id: 'draft',
							label: __( 'Draft', 'feednetic' ),
							count: counts.draft,
						},
					] }
				/>
			}
			end={
				<SearchField
					value={ searchInput }
					onChange={ ( v ) =>
						v === '' ? clearSearch() : setSearchInput( v )
					}
					placeholder={ __( 'Search feeds', 'feednetic' ) }
					label={ __( 'Search feeds by name', 'feednetic' ) }
				/>
			}
		/>
	);

	let emptyMessage: string | null = null;
	if ( feeds.length === 0 ) {
		if ( search !== '' ) {
			emptyMessage = sprintf(
				/* translators: %s: search text */
				__( 'No feeds match "%s".', 'feednetic' ),
				search
			);
		} else {
			emptyMessage =
				status === 'draft'
					? __( 'No draft feeds.', 'feednetic' )
					: __( 'No published feeds.', 'feednetic' );
		}
	}
	const emptyRow =
		emptyMessage !== null ? (
			<NoMatches
				message={ emptyMessage }
				// Search keeps the selected tab; Clear only empties the search.
				onClear={
					search !== '' ? clearSearch : () => setStatus( 'all' )
				}
				actionLabel={
					search !== '' ? undefined : __( 'Show all', 'feednetic' )
				}
			/>
		) : null;

	return (
		<div className="fn-page fn-page--feeds">
			{ header }

			<div className="fn-list-card fn-feeds-card">
				{ toolbar }

				{ /* Desktop table — hidden below 782px via CSS */ }
				<table className="fn-table fn-feeds-table">
					<thead>
						<tr>
							<th>{ __( 'Feed', 'feednetic' ) }</th>
							<th className="fn-feed-col-updated">
								{ __( 'Updated', 'feednetic' ) }
							</th>
							<th className="fn-feed-col-status">
								{ __( 'Status', 'feednetic' ) }
							</th>
							<th className="fn-col-actions">
								<span className="screen-reader-text">
									{ __( 'Actions', 'feednetic' ) }
								</span>
							</th>
						</tr>
					</thead>
					<tbody>
						{ feeds.map( ( feed ) => (
							<FeedRow
								key={ feed.id }
								feed={ feed }
								onEdit={ () => onEdit( feed.id ) }
								onDuplicate={ () =>
									duplicateMut.mutate( feed.id )
								}
								onPublish={ () => publishMut.mutate( feed.id ) }
								onDelete={ () => setConfirming( feed ) }
								notify={ notify }
							/>
						) ) }
					</tbody>
				</table>

				{ /* Mobile card list — shown below 782px via CSS */ }
				{ feeds.length > 0 && (
					<div className="fn-feed-card-list">
						{ feeds.map( ( feed ) => (
							<FeedMobileCard
								key={ feed.id }
								feed={ feed }
								onEdit={ () => onEdit( feed.id ) }
								onDuplicate={ () =>
									duplicateMut.mutate( feed.id )
								}
								onPublish={ () => publishMut.mutate( feed.id ) }
								onDelete={ () => setConfirming( feed ) }
								notify={ notify }
							/>
						) ) }
					</div>
				) }

				{ emptyRow }

				<div className="fn-table-footer">
					<span aria-live="polite">{ footerLabel }</span>
					{ pager }
				</div>
			</div>

			{ confirming !== null && (
				<ConfirmDialog
					open={ true }
					title={ sprintf(
						/* translators: %s: feed name */
						__( 'Delete "%s"?', 'feednetic' ),
						feedDisplayName( confirming.name )
					) }
					message={ deleteMessage( confirming ) }
					confirmLabel={ __( 'Delete', 'feednetic' ) }
					onConfirm={ () => {
						deleteMut.mutate( confirming.id );
						setConfirming( null );
					} }
					onCancel={ () => setConfirming( null ) }
				/>
			) }
		</div>
	);
}

// ── Feed table row ────────────────────────────────────────────────────────────

type FeedItemProps = {
	feed: Feed;
	onEdit: () => void;
	onDuplicate: () => void;
	onPublish: () => void;
	onDelete: () => void;
	notify: Notify;
};

/**
 * Menu items added by add-ons (e.g. Pro), placed between Duplicate and Delete.
 * @param feed   The feed the menu belongs to.
 * @param notify Shows a toast.
 */
function addonMenuItems( feed: Feed, notify: Notify ): KebabMenuItem[] {
	return feedMenuItems().map( ( { label, icon: Icon, onSelect } ) => ( {
		label,
		icon: Icon ? <Icon /> : undefined,
		onClick: () => onSelect( feed, { notify } ),
	} ) );
}

function FeedRow( {
	feed,
	onEdit,
	onDuplicate,
	onPublish,
	onDelete,
	notify,
}: FeedItemProps ) {
	const shortcode = `[feednetic id="${ feed.id }"]`;

	const kebabItems = [
		{
			label: __( 'Edit', 'feednetic' ),
			icon: <Pencil size={ 14 } />,
			onClick: onEdit,
		},
		...( feed.status === 'draft'
			? [
					{
						label: __( 'Publish', 'feednetic' ),
						icon: <Globe size={ 14 } />,
						onClick: onPublish,
					},
				]
			: [] ),
		{
			label: __( 'Duplicate', 'feednetic' ),
			icon: <Copy size={ 14 } />,
			onClick: onDuplicate,
		},
		...addonMenuItems( feed, notify ),
		{
			label: __( 'Delete', 'feednetic' ),
			icon: <Trash2 size={ 14 } />,
			danger: true,
			onClick: onDelete,
		},
	];

	function handleRowClick( e: React.MouseEvent< HTMLTableRowElement > ) {
		if ( ( e.target as HTMLElement ).closest( 'button, a' ) ) {
			return;
		}
		onEdit();
	}

	const statusVariant = feed.status === 'publish' ? 'published' : 'neutral';
	const statusLabel =
		feed.status === 'publish'
			? __( 'Published', 'feednetic' )
			: __( 'Draft', 'feednetic' );

	return (
		<tr
			className="fn-feed-row"
			data-id={ feed.id }
			onClick={ handleRowClick }
			tabIndex={ 0 }
			onKeyDown={ ( e ) => {
				if ( e.key === 'Enter' || e.key === ' ' ) {
					e.preventDefault();
					onEdit();
				}
			} }
		>
			<td>
				<div className="fn-feed-identity">
					<MiniMosaic
						thumbs={ feed.preview_thumbs ?? [] }
						size={ 40 }
						alt={ feedDisplayName( feed.name ) }
					/>
					<div className="fn-feed-info">
						<FeedName name={ feed.name } className="fn-feed-name" />
						<span className="fn-feed-meta">
							{ feedMeta( feed ) }
						</span>
					</div>
				</div>
			</td>
			<td className="fn-feed-col-updated">
				<Tooltip
					content={
						feed.updated_at
							? parseUtc( feed.updated_at ).toLocaleString()
							: ''
					}
				>
					<span className="fn-last-sync">
						{ relativeTime( feed.updated_at ) }
					</span>
				</Tooltip>
			</td>
			<td className="fn-feed-col-status">
				<Pill variant={ statusVariant } dot>
					{ statusLabel }
				</Pill>
			</td>
			<td
				className="fn-col-actions"
				onClick={ ( e ) => e.stopPropagation() }
			>
				<div className="fn-row-actions">
					<CopyButton
						variant="icon"
						text={ shortcode }
						label={ __( 'Copy shortcode', 'feednetic' ) }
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

// ── Mobile feed card ──────────────────────────────────────────────────────────

function FeedMobileCard( {
	feed,
	onEdit,
	onDuplicate,
	onPublish,
	onDelete,
	notify,
}: FeedItemProps ) {
	const shortcode = `[feednetic id="${ feed.id }"]`;

	const kebabItems = [
		{
			label: __( 'Edit', 'feednetic' ),
			icon: <Pencil size={ 14 } />,
			onClick: onEdit,
		},
		...( feed.status === 'draft'
			? [
					{
						label: __( 'Publish', 'feednetic' ),
						icon: <Globe size={ 14 } />,
						onClick: onPublish,
					},
				]
			: [] ),
		{
			label: __( 'Duplicate', 'feednetic' ),
			icon: <Copy size={ 14 } />,
			onClick: onDuplicate,
		},
		...addonMenuItems( feed, notify ),
		{
			label: __( 'Delete', 'feednetic' ),
			icon: <Trash2 size={ 14 } />,
			danger: true,
			onClick: onDelete,
		},
	];

	const statusVariant = feed.status === 'publish' ? 'published' : 'neutral';
	const statusLabel =
		feed.status === 'publish'
			? __( 'Published', 'feednetic' )
			: __( 'Draft', 'feednetic' );

	return (
		<div
			className="fn-feed-card"
			data-id={ feed.id }
			role="button"
			tabIndex={ 0 }
			onClick={ onEdit }
			onKeyDown={ ( e ) => {
				if ( e.key === 'Enter' || e.key === ' ' ) {
					e.preventDefault();
					onEdit();
				}
			} }
		>
			<div className="fn-feed-card__header">
				<MiniMosaic
					thumbs={ feed.preview_thumbs ?? [] }
					size={ 40 }
					alt={ feedDisplayName( feed.name ) }
				/>
				<div className="fn-feed-info">
					<FeedName name={ feed.name } className="fn-feed-name" />
					<span className="fn-feed-meta">{ feedMeta( feed ) }</span>
				</div>
				<div
					role="presentation"
					onClick={ ( e ) => e.stopPropagation() }
				>
					<KebabMenu
						items={ kebabItems }
						label={ __( 'More actions', 'feednetic' ) }
					/>
				</div>
			</div>
			<div className="fn-feed-card__meta">
				<Pill variant={ statusVariant } dot>
					{ statusLabel }
				</Pill>
				<span className="fn-source-card__sep" aria-hidden>
					·
				</span>
				<span className="fn-last-sync">
					{ relativeTime( feed.updated_at ) }
				</span>
			</div>
			<div
				className="fn-feed-card__actions"
				role="presentation"
				onClick={ ( e ) => e.stopPropagation() }
			>
				<CopyButton
					variant="icon"
					text={ shortcode }
					label={ __( 'Copy shortcode', 'feednetic' ) }
				/>
			</div>
		</div>
	);
}
