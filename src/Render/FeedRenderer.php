<?php
/**
 * Feed renderer.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Render;

defined( 'ABSPATH' ) || exit;

use Feednetic\FeedSettings\SettingsValidator;
use Feednetic\FeedSettings\StyleTemplates;
use Feednetic\Integration\PlacementRegistry;
use Feednetic\Repository\FeedRepository;
use Feednetic\Repository\MediaRepository;
use Feednetic\Repository\PostRepository;
use Feednetic\Repository\SourceRepository;

/**
 * Assembles and returns server-side HTML for a feed.
 *
 * Assets (style + script) are enqueued on the first call so they are output
 * by wp_footer() even when the shortcode runs after wp_head().
 */
final class FeedRenderer {

	/** @var FeedRepository */
	private $feeds;

	/** @var PostRepository */
	private $posts;

	/** @var MediaRepository */
	private $media;

	/** @var TemplateLocator */
	private $locator;

	/** @var PlacementRegistry */
	private $placements;

	/** @var SourceRepository|null */
	private $sources;

	/** @var bool — tracks whether wp_enqueue_* has been called this request */
	private static $assetsEnqueued = false;

	/** @var array<string,mixed> */
	private static $defaults = [
		'layout'               => 'grid',
		'count'                => 12,
		'columns_desktop'      => 3,
		'columns_tablet'       => 2,
		'columns_mobile'       => 1,
		'load_more'            => true,
		'hide_fb_page_updates' => true,
	];

	public function __construct(
		FeedRepository $feeds,
		PostRepository $posts,
		MediaRepository $media,
		TemplateLocator $locator,
		?PlacementRegistry $placements = null,
		?SourceRepository $sources = null
	) {
		$this->feeds      = $feeds;
		$this->posts      = $posts;
		$this->media      = $media;
		$this->locator    = $locator;
		$this->placements = $placements ?? new PlacementRegistry();
		$this->sources    = $sources;
	}

	/**
	 * Renders a complete feed wrapper with posts.
	 *
	 * Returns an empty string when the feed is not found or (unless $allowDraft
	 * is true) not published. Pass $allowDraft = true only from the block editor
	 * ServerSideRender preview so authors can see draft feeds before publishing.
	 *
	 * @param array<string,mixed> $overrides  Settings to merge over stored feed settings.
	 * @param bool                $allowDraft When true, draft feeds are rendered.
	 * @param bool                $fullRender True when the caller needs the complete markup
	 *                                        (REST, previews). Passed to feednetic/render/after_feed_html
	 *                                        so add-ons can skip deferred-loading wrappers.
	 */
	public function render( int $feedId, array $overrides = [], bool $allowDraft = false, bool $fullRender = false ): string {
		$feed = $this->feeds->findById( $feedId );
		if ( null === $feed ) {
			return $allowDraft ? '' : $this->draftNotice( $feedId );
		}
		if ( ! $allowDraft && 'publish' !== (string) $feed['status'] ) {
			return $this->draftNotice( $feedId );
		}

		// Clamp overrides so callers (shortcode, block, preview) cannot exceed schema bounds.
		$overrides   = SettingsValidator::validate( $overrides );
		$settings    = $this->mergeSettings( (string) ( $feed['settings'] ?? '{}' ), $overrides );
		$limit       = (int) $settings['count'];
		$primary     = $this->feeds->getPrimarySource( $feedId );
		$feedSources = null !== $primary ? [ $primary ] : [];
		// One extra row tells whether "Load more" has anything to load.
		$posts   = $this->posts->findByFeedForRender( $feedId, $limit + 1, 0, ! empty( $settings['hide_fb_page_updates'] ), empty( $settings['include_text_posts'] ), $settings );
		$hasMore = count( $posts ) > $limit;
		$posts   = array_slice( $posts, 0, $limit );
		// "Load more" continues from the rows read here (not from the tiles on
		// the page: a post with nothing to show renders no tile).
		$nextOffset = count( $posts );
		$posts      = $this->filterPosts( $posts, $feedId, $settings, [ 'mode' => 'feed' ] );

		$this->enqueueAssets();

		// Record which WP post/page this feed is embedded on. get_the_ID() returns
		// 0 inside REST handlers and block-theme template parts (headless); those
		// are intentionally skipped — only real post/page contexts are tracked.
		$pageId = (int) get_the_ID();
		if ( $pageId > 0 ) {
			$this->placements->record( $feedId, $pageId );
		}

		if ( empty( $posts ) ) {
			$html = $this->renderEmpty(
				[
					'feed'     => $feed,
					'settings' => $settings,
				]
			);
			return $this->filterFeedHtml( $html, $feedId, $settings, $fullRender );
		}

		$mediaByPost    = $this->buildMediaMap( $posts );
		$posts          = $this->applyPostDataFilter( $posts, $settings );
		$layoutTemplate = $this->layoutTemplate( sanitize_key( (string) ( $settings['layout'] ?? 'grid' ) ) );
		$source         = $this->buildSourceRows( $feedSources )[0] ?? null;

		$html = $this->locator->render(
			'feed.php',
			[
				'feed'           => $feed,
				'settings'       => $settings,
				'posts'          => $posts,
				'mediaByPost'    => $mediaByPost,
				'locator'        => $this->locator,
				'layoutTemplate' => $layoutTemplate,
				'source'         => $source,
				'hasMore'        => $hasMore,
				'nextOffset'     => $nextOffset,
				'perPage'        => $limit,
			]
		);

		return $this->filterFeedHtml( $html, $feedId, $settings, $fullRender );
	}

	/**
	 * Runs the post list through feednetic/render/posts.
	 *
	 * @param  array<int,array<string,mixed>> $posts
	 * @param  array<string,mixed>            $settings
	 * @param  array<string,mixed>            $context  'mode' => feed|items|preview, plus mode-specific keys.
	 * @return array<int,array<string,mixed>>
	 */
	private function filterPosts( array $posts, int $feedId, array $settings, array $context ): array {
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$filtered = apply_filters( 'feednetic/render/posts', $posts, $feedId, $settings, $context );
		return is_array( $filtered ) ? array_values( $filtered ) : $posts;
	}

	/**
	 * Runs the final feed HTML through feednetic/render/after_feed_html.
	 *
	 * The HTML going in is the templates' own output, built from escaped
	 * parts. When a filter returns something else (e.g. Pro's AJAX-load
	 * placeholder), that result is escaped with wp_kses() and
	 * AllowedHtml::feed(), so no filtered HTML reaches the page unescaped.
	 *
	 * @param array<string,mixed> $settings
	 */
	private function filterFeedHtml( string $html, int $feedId, array $settings, bool $fullRender ): string {
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$filtered = (string) apply_filters( 'feednetic/render/after_feed_html', $html, $feedId, $settings, $fullRender );
		return $filtered === $html ? $html : wp_kses( $filtered, AllowedHtml::feed() );
	}

	/**
	 * Resolves a layout slug to its template relative path via the feednetic/layouts filter.
	 * Falls back to the conventional path when the slug is not registered.
	 */
	private function layoutTemplate( string $layout ): string {
		/** @var array<string,string> $layouts */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$layouts = apply_filters( 'feednetic/layouts', [] );
		if ( isset( $layouts[ $layout ] ) ) {
			return $layouts[ $layout ];
		}
		// Unknown layout key: fall back to grid.
		return $layouts['grid'] ?? 'layouts/grid.php';
	}

	/**
	 * Returns an inline notice shown only to logged-in users who can edit posts.
	 * Visitors always get an empty string so the draft feed is invisible to them.
	 */
	private function draftNotice( int $feedId ): string {
		if ( ! current_user_can( 'edit_posts' ) ) {
			return '';
		}
		$editUrl = admin_url( 'admin.php?page=feednetic&view=feed&id=' . $feedId );
		return '<p class="feednetic-draft-notice" style="padding:12px 16px;border:1px dashed #aaa;background:#fffbf0;color:#666;">'
			. wp_kses(
				sprintf(
					/* translators: %s = URL to feed editor */
					__( 'This Feednetic feed is a draft. <a href="%s">Publish it</a> to show it here.', 'feednetic' ),
					esc_url( $editUrl )
				),
				[ 'a' => [ 'href' => [] ] ]
			)
			. '</p>';
	}

	/**
	 * Settings the editor applies in the preview without a server round
	 * trip: the preview renders every part they show or hide (header, its
	 * follower count and bio, Follow button and row, Load more), and the
	 * editor hides what is switched off with CSS inside the preview iframe.
	 * Add-ons add their own keys (Pro: hover_metrics) and register the
	 * matching CSS with wpFeednetic.registerPreviewStyle().
	 *
	 * @return string[]
	 */
	public static function previewClientToggles(): array {
		$keys = [ 'header_enabled', 'header_show_followers', 'header_show_bio', 'buttons_follow', 'buttons_load_more' ];
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$keys = apply_filters( 'feednetic/preview/client_toggles', $keys );
		return array_values( array_filter( (array) $keys, 'is_string' ) );
	}

	/**
	 * @param  array<string,mixed> $settings
	 * @return array<string,mixed>
	 */
	private static function withAllPreviewParts( array $settings ): array {
		foreach ( self::previewClientToggles() as $key ) {
			$settings[ $key ] = true;
		}
		$settings['_preview_all_parts'] = true;
		return $settings;
	}

	/**
	 * Renders a feed preview from one account and ad-hoc settings.
	 *
	 * Used by POST /preview when no feed_id is supplied. A temporary, in-memory
	 * feed row is synthesised so the template receives the same shape as render().
	 * No rows are written to the database.
	 *
	 * $feedId is used for the fake feed's id so the feed root gets the same
	 * .feednetic-feed-{id} class as on the site (theme CSS matches the preview).
	 *
	 * @param array<string,mixed> $settings  Settings to merge over defaults.
	 * @param int                 $sourceId  The account whose posts are previewed.
	 * @param int                 $feedId    Real feed ID — used only for feed root class.
	 * @param array<string,mixed> $context   Extra context for feednetic/render/posts (see feednetic/preview/context).
	 * @return string Rendered HTML.
	 */
	public function renderPreview( array $settings, int $sourceId, int $feedId = 0, array $context = [] ): string {
		$settings = self::withAllPreviewParts( StyleTemplates::resolve( array_merge( self::$defaults, SettingsValidator::validate( $settings ) ) ) );
		$limit    = (int) $settings['count'];

		$posts = $sourceId > 0 ? $this->posts->findBySource( $sourceId, 'timeline', $limit, 0 ) : [];

		// Apply hide_fb_page_updates filter (same setting used on the frontend).
		if ( ! empty( $settings['hide_fb_page_updates'] ) ) {
			$posts = array_values(
				array_filter(
					$posts,
					static function ( array $p ): bool {
						return empty( $p['is_page_update'] );
					}
				)
			);
		}

		// Exclude text-type posts unless include_text_posts is enabled.
		if ( empty( $settings['include_text_posts'] ) ) {
			$posts = array_values(
				array_filter(
					$posts,
					static function ( array $p ): bool {
						return 'text' !== ( $p['type'] ?? '' );
					}
				)
			);
		}

		$posts = $this->filterPosts(
			$posts,
			$feedId,
			$settings,
			array_merge(
				$context,
				[
					'mode'      => 'preview',
					'source_id' => $sourceId,
				]
			)
		);
		$posts = array_slice( $posts, 0, $limit );

		// "Load more" exactly as on the page: asked of the page's own render
		// query (with every add-on's render/query_clauses — e.g. Pro's merged
		// accounts, hidden posts, keywords), for the unsaved selection in
		// $context: shown only when a post exists after "Number of posts".
		$hasMore = $sourceId > 0 && [] !== $this->posts->findByFeedForRender(
			$feedId,
			1,
			$limit,
			! empty( $settings['hide_fb_page_updates'] ),
			empty( $settings['include_text_posts'] ),
			$settings,
			array_merge(
				$context,
				[
					'mode'      => 'preview',
					'source_id' => $sourceId,
				]
			)
		);

		// Synthesise a minimal feed row so templates can access $feed['id'] etc.
		// Use the real $feedId so the feed root gets the same .feednetic-feed-{id}
		// class as on the site.
		$fakeFeed = [
			'id'         => $feedId,
			'name'       => '',
			'status'     => 'publish',
			'settings'   => (string) wp_json_encode( $settings ),
			'created_at' => '',
			'updated_at' => '',
		];

		$this->enqueueAssets();

		if ( empty( $posts ) ) {
			return $this->renderEmpty(
				[
					'feed'     => $fakeFeed,
					'settings' => $settings,
				]
			);
		}

		$mediaByPost    = $this->buildMediaMap( $posts );
		$posts          = $this->applyPostDataFilter( $posts, $settings );
		$layoutTemplate = $this->layoutTemplate( sanitize_key( (string) ( $settings['layout'] ?? 'grid' ) ) );
		// Preview only: posts whose image is still downloading get a loading
		// tile (post.php) instead of no tile; the editor refreshes the preview
		// until they are ready. The page never shows such posts.
		$settings['_preview_pending'] = $this->pendingPostIds( $posts, $mediaByPost );
		$source                       = $this->sources && $sourceId > 0 ? ( $this->sources->findSourcesByIds( [ $sourceId ] )[0] ?? null ) : null;

		// Detect whether all visual posts (image/video/carousel) have pending media
		// (rows exist in DB but none have finished downloading yet). Posts that have
		// no media rows at all — e.g. newly ingested posts before the pipeline runs
		// or posts created without media objects — are NOT counted as pending.
		$imagePosts      = array_filter(
			$posts,
			static function ( array $p ): bool {
				return in_array( (string) ( $p['type'] ?? '' ), [ 'image', 'video', 'carousel' ], true );
			}
		);
		$mediaAllPending = false;
		if ( ! empty( $imagePosts ) ) {
			$pendingCount = 0;
			foreach ( $imagePosts as $p ) {
				$postId   = (int) $p['id'];
				$allMedia = $this->media->findByPostId( $postId );
				if ( ! empty( $allMedia ) && empty( $mediaByPost[ $postId ] ) ) {
					++$pendingCount;
				}
			}
			$mediaAllPending = $pendingCount > 0 && count( $imagePosts ) === $pendingCount;
		}

		if ( $mediaAllPending ) {
			return $this->renderEmpty(
				[
					'feed'       => $fakeFeed,
					'settings'   => $settings,
					'processing' => true,
				]
			);
		}

		$html = $this->locator->render(
			'feed.php',
			[
				'feed'           => $fakeFeed,
				'settings'       => $settings,
				'posts'          => $posts,
				'mediaByPost'    => $mediaByPost,
				'locator'        => $this->locator,
				'layoutTemplate' => $layoutTemplate,
				'source'         => $source,
				'hasMore'        => $hasMore,
				'nextOffset'     => $limit,
				'perPage'        => $limit,
			]
		);

		return $this->filterFeedHtml( $html, $feedId, $settings, true );
	}

	/**
	 * Renders only the post item HTML for one "Load more" step. Used by the
	 * load-more REST endpoint. Returns the post items (no wrapper), whether more
	 * exist, and the offset to continue from (rows read, so a post that renders
	 * no tile never causes a duplicate or a gap).
	 *
	 * @param int $limit  Posts per step; 0 = the feed's "Number of posts".
	 * @param int $offset Rows already shown (next_offset of the previous step).
	 * @return array{html:string,has_more:bool,next_offset:int}
	 */
	public function renderItems( int $feedId, int $limit, int $offset ): array {
		$feed = $this->feeds->findById( $feedId );
		if ( null === $feed ) {
			return [
				'html'        => '',
				'has_more'    => false,
				'next_offset' => $offset,
			];
		}

		$settings = $this->mergeSettings( (string) ( $feed['settings'] ?? '{}' ), [] );
		if ( $limit < 1 ) {
			$limit = max( 1, (int) $settings['count'] );
		}

		// Fetch one extra to determine has_more without a COUNT query.
		// The page_update filter is applied in SQL so LIMIT is accurate.
		$posts   = $this->posts->findByFeedForRender( $feedId, $limit + 1, $offset, ! empty( $settings['hide_fb_page_updates'] ), empty( $settings['include_text_posts'] ), $settings );
		$hasMore = count( $posts ) > $limit;
		$posts   = array_slice( $posts, 0, $limit );
		$next    = $offset + count( $posts );
		$posts   = $this->filterPosts(
			$posts,
			$feedId,
			$settings,
			[
				'mode'   => 'items',
				'offset' => $offset,
			]
		);

		if ( empty( $posts ) ) {
			return [
				'html'        => '',
				'has_more'    => $hasMore,
				'next_offset' => $next,
			];
		}

		$mediaByPost = $this->buildMediaMap( $posts );
		$posts       = $this->applyPostDataFilter( $posts, $settings );

		$html = '';
		foreach ( $posts as $post ) {
			$html .= $this->locator->render(
				'post.php',
				[
					'post'     => $post,
					'media'    => $mediaByPost[ (int) $post['id'] ] ?? [],
					'settings' => $settings,
				]
			);
		}

		return [
			'html'        => $html,
			'has_more'    => $hasMore,
			'next_offset' => $next,
		];
	}

	public function enqueueAssets(): void {
		if ( self::$assetsEnqueued ) {
			return;
		}
		self::$assetsEnqueued = true;

		// Block themes render templates before wp_enqueue_scripts: register
		// now so the handles exist when they are enqueued.
		if ( ! wp_style_is( 'feednetic-frontend', 'registered' ) ) {
			self::registerAssets();
		}
		wp_enqueue_style( 'feednetic-frontend' );
		wp_enqueue_script( 'feednetic-frontend' );
	}

	/**
	 * Registers (but does not enqueue) the frontend style and script.
	 * Called on wp_enqueue_scripts.
	 */
	public static function registerAssets(): void {
		if ( wp_style_is( 'feednetic-frontend', 'registered' ) ) {
			return; // Already registered early by enqueueAssets().
		}
		$assetFile = FEEDNETIC_DIR . 'build/frontend.asset.php';
		$asset     = is_readable( $assetFile )
			? (array) include $assetFile
			: [
				'dependencies' => [],
				'version'      => FEEDNETIC_VERSION,
			];

		wp_register_style(
			'feednetic-frontend',
			FEEDNETIC_URL . 'build/style-frontend.css',
			[],
			// Its own content hash: the JS hash does not change when only CSS does.
			\Feednetic\AssetVersion::of( 'build/style-frontend.css' )
		);

		wp_register_script(
			'feednetic-frontend',
			FEEDNETIC_URL . 'build/frontend.js',
			(array) ( $asset['dependencies'] ?? [] ),
			(string) ( $asset['version'] ?? FEEDNETIC_VERSION ),
			[ 'in_footer' => true ]
		);

		wp_localize_script(
			'feednetic-frontend',
			'feednetic',
			[
				'restUrl' => get_rest_url(),
				'i18n'    => [
					'imageError' => __( 'Couldn’t load this image', 'feednetic' ),
					'loading'    => __( 'Loading image…', 'feednetic' ),
				],
			]
		);
	}

	/**
	 * Normalises source rows so templates always use 'id' as the source primary key.
	 * getSources() returns rows with 'source_id'; findSourcesByIds() returns 'id'.
	 *
	 * @param  array<int,array<string,mixed>> $rows
	 * @return array<int,array<string,mixed>>
	 */
	private function buildSourceRows( array $rows ): array {
		return array_values(
			array_map(
				static function ( array $row ): array {
					if ( ! isset( $row['id'] ) && isset( $row['source_id'] ) ) {
						$row['id'] = $row['source_id'];
					}
					return $row;
				},
				$rows
			)
		);
	}

	/**
	 * @param  array<int,array<string,mixed>> $posts
	 * @return array<int,array<int,array<string,mixed>>>
	 */
	private function buildMediaMap( array $posts ): array {
		$map = [];
		foreach ( $posts as $post ) {
			$postId = (int) $post['id'];
			// Only include media rows that finished processing.
			// Failed rows are excluded so images that couldn't be downloaded
			// don't produce broken <img> tags.
			$map[ $postId ] = array_values(
				array_filter(
					$this->media->findByPostId( $postId ),
					static function ( array $row ): bool {
						return 'done' === (string) ( $row['status'] ?? '' );
					}
				)
			);
		}
		return $map;
	}

	/**
	 * IDs of posts that have no finished image yet but a media row still
	 * downloading.
	 *
	 * @param  array<int,array<string,mixed>>             $posts
	 * @param  array<int,array<int,array<string,mixed>>> $mediaByPost Finished media per post (buildMediaMap()).
	 * @return int[]
	 */
	private function pendingPostIds( array $posts, array $mediaByPost ): array {
		$ids = [];
		foreach ( $posts as $post ) {
			$postId = (int) $post['id'];
			if ( ! empty( $mediaByPost[ $postId ] ) ) {
				continue;
			}
			foreach ( $this->media->findByPostId( $postId ) as $row ) {
				if ( 'pending' === (string) ( $row['status'] ?? '' ) ) {
					$ids[] = $postId;
					break;
				}
			}
		}
		return $ids;
	}

	/**
	 * @param  array<string,mixed> $overrides
	 * @return array<string,mixed>
	 */
	private function mergeSettings( string $json, array $overrides ): array {
		$stored = json_decode( $json, true );
		$stored = is_array( $stored ) ? $stored : [];
		return StyleTemplates::resolve( array_merge( self::$defaults, $stored, $overrides ) );
	}

	/**
	 * Runs each post row through the feednetic/render/post_data filter, allowing
	 * add-ons to mutate or annotate individual posts before they reach templates.
	 *
	 * @param  array<int,array<string,mixed>> $posts
	 * @param  array<string,mixed>            $settings
	 * @return array<int,array<string,mixed>>
	 */
	private function applyPostDataFilter( array $posts, array $settings ): array {
		return array_values(
			array_map(
				static function ( array $post ) use ( $settings ): array {
					// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
					return (array) apply_filters( 'feednetic/render/post_data', $post, $settings );
				},
				$posts
			)
		);
	}

	/**
	 * Empty / "still downloading" notice. Only site managers see it; visitors
	 * get no output. Checked here, not only in empty.php, so a theme override
	 * of the template cannot show the notice to visitors.
	 *
	 * @param array<string,mixed> $vars Template variables.
	 */
	private function renderEmpty( array $vars ): string {
		if ( ! current_user_can( 'manage_options' ) ) {
			return '';
		}
		return $this->locator->render( 'empty.php', $vars );
	}
}
