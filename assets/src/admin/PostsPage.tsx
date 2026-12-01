import { useState, useMemo } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
	type InfiniteData,
} from '@tanstack/react-query';
import {
	AlertCircle,
	ChevronDown,
	Heart,
	Image as ImageIcon,
	Layers,
	MessageCircle,
	Play,
	RefreshCw,
} from 'lucide-react';
import { getFeeds, getSourcePosts, getSources, refreshSource } from './api';
import {
	AccountSelect,
	Button,
	EmptyState,
	ListToolbar,
	Select,
	Skeleton,
	Tooltip,
	useToast,
} from './components';
import { formatAgo, formatShortDate, parseUtc } from './time';
import { postCardActions, postsFilters } from './registry';
import type { PostCardAction } from './registry';
import type {
	Feed,
	ModerationPost,
	Source,
	SourcePostsResponse,
} from './types';

const PER_PAGE = 24;

type PostsData = InfiniteData< SourcePostsResponse, number >;

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate( value: string ): string {
	const date = parseUtc( value );
	return Number.isNaN( date.getTime() ) ? '' : formatShortDate( date );
}

function syncedLabel( iso: string | null ): string {
	if ( ! iso ) {
		return __( 'Not synced yet', 'feednetic' );
	}
	return sprintf(
		/* translators: %s: relative time, e.g. "12 min ago", "1 day ago" */
		__( 'Synced %s', 'feednetic' ),
		formatAgo( iso )
	);
}

function firstLine( text: string | null ): string {
	if ( ! text ) {
		return '';
	}
	return (
		text
			.split( /\r?\n/ )
			.find( ( l ) => l.trim() !== '' )
			?.trim() ?? ''
	);
}

function compact( n: number ): string {
	return new Intl.NumberFormat( undefined, {
		notation: 'compact',
		maximumFractionDigits: 1,
	} ).format( n );
}

function shortenUrls( text: string ): string {
	return text.replace( /https?:\/\/\S+/g, ( url ) => {
		try {
			return new URL( url ).hostname.replace( /^www\./, '' ) + '/…';
		} catch {
			return url;
		}
	} );
}

// ── Page ──────────────────────────────────────────────────────────────────────

interface PostsPageProps {
	/** Source id from the URL (?source=). Falls back to the first source. */
	sourceId?: number | null;
	onSourceChange?: ( id: number ) => void;
	onConnect?: () => void;
}

export function PostsPage( {
	sourceId,
	onSourceChange,
	onConnect,
}: PostsPageProps = {} ) {
	// Values of filters registered by add-ons (window.wpFeednetic.registerPostsFilter).
	const filters = postsFilters();
	const [ filterValues, setFilterValues ] = useState<
		Record< string, string >
	>( () => {
		const params = new URLSearchParams( window.location.search );
		const out: Record< string, string > = {};
		for ( const f of filters ) {
			const v = params.get( f.param );
			if ( v && f.options.some( ( o ) => o.value === v ) ) {
				out[ f.param ] = v;
			}
		}
		return out;
	} );
	const [ hideText, setHideText ] = useState( false );
	const { addToast } = useToast();
	const qc = useQueryClient();

	const { data: sources, isLoading: sourcesLoading } = useQuery( {
		queryKey: [ 'sources' ],
		queryFn: getSources,
	} );

	const { data: feeds } = useQuery< Feed[] >( {
		queryKey: [ 'feeds' ],
		queryFn: getFeeds,
	} );

	const activeSource: Source | null =
		sources?.find( ( s ) => s.id === sourceId ) ?? sources?.[ 0 ] ?? null;
	const activeId = activeSource?.id ?? null;
	const queryKey = [ 'posts', activeId, filterValues ];

	const posts = useInfiniteQuery( {
		queryKey,
		queryFn: ( { pageParam } ) =>
			getSourcePosts(
				activeId as number,
				pageParam,
				PER_PAGE,
				filterValues
			),
		initialPageParam: 1,
		getNextPageParam: ( last, all ) => {
			const loaded = all.reduce( ( n, p ) => n + p.posts.length, 0 );
			return loaded < last.total && last.posts.length > 0
				? all.length + 1
				: undefined;
		},
		enabled: activeId !== null,
		// While a loaded post's image is still downloading, check again every
		// 10 s so its tile turns into the image; stop once none is pending.
		refetchInterval: ( query ) =>
			query.state.data?.pages.some( ( page ) =>
				page.posts.some(
					( p ) => ! p.thumbnail && p.media_status === 'pending'
				)
			)
				? 10_000
				: false,
	} );

	/**
	 * Merges a patch into the cached post after an add-on action saved it.
	 * @param id
	 * @param patch
	 */
	function patchPost( id: number, patch: Partial< ModerationPost > ) {
		qc.setQueryData< PostsData >( queryKey, ( old ) =>
			old
				? {
						...old,
						pages: old.pages.map( ( page ) => ( {
							...page,
							posts: page.posts.map( ( p ) =>
								p.id === id ? { ...p, ...patch } : p
							),
						} ) ),
					}
				: old
		);
		// Lists for other filter values are now stale; refetch when next opened.
		qc.invalidateQueries( {
			queryKey: [ 'posts', activeId ],
			refetchType: 'none',
		} );
	}

	const actions = postCardActions();

	const syncMut = useMutation( {
		mutationFn: () => refreshSource( activeId as number ),
		onSuccess: () => {
			qc.invalidateQueries( { queryKey: [ 'sources' ] } );
			qc.invalidateQueries( { queryKey: [ 'posts', activeId ] } );
		},
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	const items: ModerationPost[] =
		posts.data?.pages.flatMap( ( p ) => p.posts ) ?? [];
	const total = posts.data?.pages[ 0 ]?.total ?? 0;

	const textInFeeds = useMemo( () => {
		if ( ! feeds || ! activeSource ) {
			return false;
		}
		const sourceFeedIds = new Set(
			activeSource.feeds.map( ( f ) => f.id )
		);
		return feeds.some(
			( f ) =>
				sourceFeedIds.has( f.id ) &&
				f.settings.include_text_posts === true
		);
	}, [ feeds, activeSource ] );

	// Hide text posts: type='text' are new-style, type='link' without thumbnail are old-style reclassified.
	const displayItems = hideText
		? items.filter(
				( p ) =>
					p.type !== 'text' &&
					! ( p.type === 'link' && ! p.thumbnail )
			)
		: items;

	const header = (
		<div className="fn-page-header">
			<div>
				<h1 className="fn-page-title">
					{ __( 'Posts', 'feednetic' ) }
				</h1>
				<p className="fn-page-subtitle">
					{ __(
						'Posts synced from your connected accounts.',
						'feednetic'
					) }
				</p>
			</div>
		</div>
	);

	if ( sourcesLoading ) {
		return (
			<div className="fn-page">
				{ header }
				<PostsSkeleton />
			</div>
		);
	}

	if ( ! activeSource ) {
		return (
			<div className="fn-page">
				{ header }
				<EmptyState
					icon={ <ImageIcon size={ 24 } /> }
					title={ __( 'No accounts connected', 'feednetic' ) }
					description={ __(
						'Connect an Instagram or Facebook account to manage its posts.',
						'feednetic'
					) }
					action={
						onConnect ? (
							<Button onClick={ onConnect }>
								{ __( 'Connect account', 'feednetic' ) }
							</Button>
						) : undefined
					}
				/>
			</div>
		);
	}

	let body: React.ReactNode;
	if ( posts.isLoading ) {
		body = <PostsSkeleton />;
	} else if ( posts.isError ) {
		body = (
			<EmptyState
				icon={ <ImageIcon size={ 24 } /> }
				title={ __( "Couldn't load posts", 'feednetic' ) }
				description={ ( posts.error as Error ).message }
				action={
					<Button
						variant="secondary"
						onClick={ () => posts.refetch() }
					>
						{ __( 'Try again', 'feednetic' ) }
					</Button>
				}
			/>
		);
	} else if ( items.length === 0 ) {
		body = (
			<EmptyPosts
				filtered={ Object.values( filterValues ).some( Boolean ) }
				source={ activeSource }
				onSync={ () => syncMut.mutate() }
				syncPending={ syncMut.isPending }
			/>
		);
	} else {
		body = (
			<>
				<ul className="fn-posts-grid">
					{ displayItems.map( ( post ) => (
						<PostCard
							key={ post.id }
							post={ post }
							textInFeeds={ textInFeeds }
							actions={ actions }
							onChange={ ( patch ) =>
								patchPost( post.id, patch )
							}
						/>
					) ) }
				</ul>
				<div className="fn-posts-footer">
					{ posts.hasNextPage && (
						<Button
							variant="secondary"
							onClick={ () => posts.fetchNextPage() }
							disabled={ posts.isFetchingNextPage }
						>
							<ChevronDown size={ 16 } aria-hidden="true" />
							{ posts.isFetchingNextPage
								? __( 'Loading…', 'feednetic' )
								: __( 'Load more', 'feednetic' ) }
						</Button>
					) }
					<span className="fn-posts-footer__count">
						{ sprintf(
							/* translators: 1: number of posts shown, 2: total number of posts */
							_n(
								'Showing %1$d of %2$d post',
								'Showing %1$d of %2$d posts',
								total,
								'feednetic'
							),
							displayItems.length,
							total
						) }
					</span>
				</div>
			</>
		);
	}

	return (
		<div className="fn-page">
			{ header }
			<div className="fn-list-card fn-posts-card">
				<ListToolbar
					className="fn-posts-controls"
					start={
						<>
							<AccountSelect
								aria-label={ __( 'Account', 'feednetic' ) }
								value={ activeSource.id }
								onChange={ ( id ) => onSourceChange?.( id ) }
								options={ ( sources ?? [] ).map( ( s ) => ( {
									id: s.id,
									name: s.name,
									network: s.platform,
									avatarUrl: s.avatar_url,
									status: s.ui_status,
									nextFetchAt: s.next_fetch_at,
								} ) ) }
							/>
							{ filters.map( ( f ) => (
								<Select
									key={ f.param }
									aria-label={ f.label }
									options={ f.options }
									value={
										filterValues[ f.param ] ??
										f.options[ 0 ]?.value ??
										''
									}
									onChange={ ( v ) =>
										setFilterValues( {
											...filterValues,
											[ f.param ]: v,
										} )
									}
								/>
							) ) }
						</>
					}
					end={
						<>
							<label
								className="fn-posts-filter-text"
								htmlFor="fn-posts-hide-text"
							>
								<input
									id="fn-posts-hide-text"
									type="checkbox"
									checked={ hideText }
									onChange={ ( e ) =>
										setHideText( e.target.checked )
									}
								/>
								{ __( 'Hide text-only posts', 'feednetic' ) }
							</label>
							<button
								type="button"
								className="fn-posts-synced fn-posts-synced--btn"
								onClick={ () => syncMut.mutate() }
								disabled={ syncMut.isPending }
								aria-label={ __( 'Sync now', 'feednetic' ) }
							>
								<RefreshCw
									size={ 14 }
									aria-hidden="true"
									className={
										syncMut.isPending ? 'fn-spin' : ''
									}
								/>
								{ syncMut.isPending
									? __( 'Syncing…', 'feednetic' )
									: syncedLabel(
											activeSource.last_fetched_at
										) }
							</button>
						</>
					}
				/>
				<div className="fn-posts">{ body }</div>
			</div>
		</div>
	);
}

// ── Pieces ────────────────────────────────────────────────────────────────────

function PostsSkeleton() {
	// Same structure as a loaded card: square image, one caption line, the
	// meta row, and the actions row when add-ons register card actions.
	const hasFooter = postCardActions().some( ( a ) =>
		[ 'body', 'actions' ].includes( a.slot ?? 'media' )
	);
	return (
		<div className="fn-posts" aria-busy="true">
			<ul className="fn-posts-grid" aria-hidden="true">
				{ Array.from( { length: 12 }, ( _, i ) => (
					<li key={ i } className="fn-pskel">
						<Skeleton
							height="auto"
							radius={ 0 }
							className="fn-pcard__skeleton"
						/>
						<div className="fn-pcard__body">
							<Skeleton height={ 16 } width="85%" />
							<div className="fn-pcard__meta">
								<Skeleton height={ 12 } width="35%" />
								<Skeleton height={ 12 } width="30%" />
							</div>
						</div>
						{ hasFooter && (
							<div className="fn-pcard__footer">
								<Skeleton height={ 12 } width="55%" />
							</div>
						) }
					</li>
				) ) }
			</ul>
		</div>
	);
}

function EmptyPosts( {
	filtered,
	source,
	onSync,
	syncPending,
}: {
	filtered: boolean;
	source: Source;
	onSync: () => void;
	syncPending: boolean;
} ) {
	if ( filtered ) {
		return (
			<EmptyState
				icon={ <ImageIcon size={ 24 } /> }
				title={ __( 'No posts match this filter.', 'feednetic' ) }
			/>
		);
	}
	if ( source.status === 'error' && source.last_error ) {
		return (
			<EmptyState
				icon={ <AlertCircle size={ 24 } /> }
				title={ __( 'Sync failed', 'feednetic' ) }
				description={ source.last_error }
				action={
					<Button
						variant="secondary"
						onClick={ onSync }
						disabled={ syncPending }
					>
						<RefreshCw size={ 14 } aria-hidden="true" />
						{ syncPending
							? __( 'Syncing…', 'feednetic' )
							: __( 'Sync now', 'feednetic' ) }
					</Button>
				}
			/>
		);
	}
	return (
		<EmptyState
			icon={ <ImageIcon size={ 24 } /> }
			title={ __( 'Posts are on their way…', 'feednetic' ) }
			description={ __(
				"We're fetching posts from this account. They'll show up here shortly.",
				'feednetic'
			) }
			action={
				<Button
					variant="secondary"
					onClick={ onSync }
					disabled={ syncPending }
				>
					<RefreshCw size={ 14 } aria-hidden="true" />
					{ syncPending
						? __( 'Syncing…', 'feednetic' )
						: __( 'Sync now', 'feednetic' ) }
				</Button>
			}
		/>
	);
}

interface PostCardProps {
	post: ModerationPost;
	textInFeeds: boolean;
	actions: PostCardAction[];
	onChange: ( patch: Partial< ModerationPost > ) => void;
}

function PostCard( { post, textInFeeds, actions, onChange }: PostCardProps ) {
	const extraClass = actions
		.map( ( a ) => a.className?.( post ) ?? '' )
		.filter( Boolean )
		.join( ' ' );
	const renderSlot = ( slots: Array< 'media' | 'body' | 'actions' > ) =>
		actions
			.filter( ( a ) => slots.includes( a.slot ?? 'media' ) )
			.map( ( a ) => {
				const Action = a.component;
				return (
					<Action key={ a.id } post={ post } onChange={ onChange } />
				);
			} );
	const caption = firstLine( post.text );
	const isTextType = post.type === 'text';
	const isLinkType = post.type === 'link';
	const hasThumb = !! post.thumbnail;
	// Old DB records with type='link' and no thumbnail share the same link-card display.
	const isLinkCard =
		! hasThumb && ( ( isTextType && !! post.link_url ) || isLinkType );
	const isPlainText = ! hasThumb && isTextType && ! post.link_url;
	const isPending = ! hasThumb && post.media_status === 'pending';
	const isFailed = ! hasThumb && post.media_status === 'failed';
	const isVideo = post.type === 'video';
	const isCarousel = post.media_count > 1;
	const hasMetrics = post.likes !== null || post.comments !== null;
	const hasFooter = actions.some( ( a ) =>
		[ 'body', 'actions' ].includes( a.slot ?? 'media' )
	);

	const textBadgeTooltip = textInFeeds
		? __( 'Shown in feeds with text-only posts enabled.', 'feednetic' )
		: __(
				'Not shown in feeds unless "Include text-only posts" is on.',
				'feednetic'
			);

	let mediaContent: React.ReactNode = null;
	if ( hasThumb ) {
		mediaContent = (
			<img
				className="fn-pcard__img"
				src={ post.thumbnail }
				alt={ caption }
				loading="lazy"
				decoding="async"
			/>
		);
	} else if ( isLinkCard ) {
		mediaContent = <LinkCard post={ post } />;
	} else if ( isPlainText ) {
		mediaContent = (
			<p className="fn-pcard__text">{ shortenUrls( post.text ?? '' ) }</p>
		);
	} else if ( isPending ) {
		mediaContent = <ProcessingPlaceholder />;
	} else if ( isFailed ) {
		mediaContent = <ImageUnavailable />;
	}

	return (
		<li className={ `fn-pcard${ extraClass ? ' ' + extraClass : '' }` }>
			<div className="fn-pcard__media">
				{ mediaContent }

				{ isVideo && (
					<span
						className="fn-pcard__badge fn-pcard__badge--play"
						aria-hidden="true"
					>
						<Play size={ 12 } fill="currentColor" />
					</span>
				) }

				{ isCarousel && (
					<span
						className="fn-pcard__badge fn-pcard__badge--count"
						aria-label={ sprintf(
							/* translators: %d: number of images in the post */
							_n(
								'Carousel, %d item',
								'Carousel, %d items',
								post.media_count,
								'feednetic'
							),
							post.media_count
						) }
					>
						<Layers size={ 11 } aria-hidden="true" />
						{ `1/${ post.media_count }` }
					</span>
				) }

				{ ( isTextType || ( isLinkType && ! hasThumb ) ) && (
					<div className="fn-pcard__text-only-wrap">
						<Tooltip content={ textBadgeTooltip } position="above">
							<span className="fn-pcard__text-badge">
								{ __( 'Text only', 'feednetic' ) }
							</span>
						</Tooltip>
					</div>
				) }

				{ renderSlot( [ 'media' ] ) }
			</div>

			<div className="fn-pcard__body">
				{ /* One caption line, always reserved (empty without a caption or
				     for text-only tiles, whose text is inside the tile), so every
				     card has the same height and footers line up. */ }
				<p
					className="fn-pcard__caption"
					aria-hidden={ hasThumb && caption ? undefined : true }
				>
					{ hasThumb && caption ? caption : '\u00a0' }
				</p>
				<div className="fn-pcard__meta">
					<time
						dateTime={ parseUtc( post.published_at ).toISOString() }
					>
						{ formatDate( post.published_at ) }
					</time>
					{ hasMetrics && (
						<span className="fn-pcard__metrics">
							{ post.likes !== null && (
								<span
									className="fn-pcard__metric"
									title={ __( 'Likes', 'feednetic' ) }
								>
									<Heart size={ 13 } aria-hidden="true" />
									{ compact( post.likes ) }
								</span>
							) }
							{ post.comments !== null && (
								<span
									className="fn-pcard__metric"
									title={ __( 'Comments', 'feednetic' ) }
								>
									<MessageCircle
										size={ 13 }
										aria-hidden="true"
									/>
									{ compact( post.comments ) }
								</span>
							) }
						</span>
					) }
				</div>
			</div>

			{ /* Card actions (add-ons: shop link, pin, hide) under a divider.
			     The row exists on every card or on none: it depends on the
			     registered actions, not on the post. */ }
			{ hasFooter && (
				<div className="fn-pcard__footer">
					{ renderSlot( [ 'body', 'actions' ] ) }
				</div>
			) }
		</li>
	);
}

function LinkCard( { post }: { post: ModerationPost } ) {
	let domain = '';
	try {
		if ( post.link_url ) {
			domain = new URL( post.link_url ).hostname.replace( /^www\./, '' );
		}
	} catch {
		domain = post.link_url ?? '';
	}
	const message = post.text ? shortenUrls( post.text ) : '';
	return (
		<div className="fn-pcard__link-card">
			{ domain && (
				<span className="fn-pcard__link-domain">{ domain }</span>
			) }
			{ post.link_title && (
				<span className="fn-pcard__link-title">
					{ post.link_title }
				</span>
			) }
			{ message && <p className="fn-pcard__link-message">{ message }</p> }
		</div>
	);
}

/** The image is still downloading: a quiet loading state, refreshed by the posts query. */
function ProcessingPlaceholder() {
	return (
		<div className="fn-pcard__processing" role="status">
			<span className="fn-pcard__spinner" aria-hidden="true" />
			<span className="fn-pcard__processing-text">
				{ __( 'Downloading image…', 'feednetic' ) }
			</span>
		</div>
	);
}

function ImageUnavailable() {
	return (
		<div className="fn-pcard__unavailable">
			<AlertCircle size={ 20 } aria-hidden="true" />
			<span>{ __( 'Image unavailable', 'feednetic' ) }</span>
		</div>
	);
}
