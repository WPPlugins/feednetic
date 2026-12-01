<?php
/**
 * REST controller: live preview.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Rest;

defined( 'ABSPATH' ) || exit;

use Feednetic\Render\FeedRenderer;

/**
 * Handles POST /preview — renders feed HTML for the admin live-preview panel.
 *
 * When a feed_id > 0 is supplied the stored feed is rendered with the provided
 * settings merged in as overrides. When feed_id is 0 (or absent) a preview is
 * rendered from scratch using only the supplied settings and source_id via
 * FeedRenderer::renderPreview().
 *
 * Admin-only. The response contains only the rendered HTML string.
 */
final class PreviewController {

	/** REST namespace shared by all Feednetic routes. */
	private const NAMESPACE = 'feednetic/v1';

	/** @var FeedRenderer */
	private $renderer;

	public function __construct( FeedRenderer $renderer ) {
		$this->renderer = $renderer;
	}

	/**
	 * Registers the rest_api_init hook.
	 */
	public function register(): void {
		add_action( 'rest_api_init', [ $this, 'registerRoutes' ] );
	}

	/**
	 * Registers all routes for this controller.
	 */
	public function registerRoutes(): void {
		register_rest_route(
			self::NAMESPACE,
			'/preview',
			[
				'methods'             => 'POST',
				'callback'            => [ $this, 'create' ],
				'permission_callback' => [ Permissions::class, 'adminOnly' ],
				'args'                => $this->args(),
			]
		);
	}

	/**
	 * Request args for POST /preview, extensible via feednetic/rest/preview_args.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	private function args(): array {
		$args = [
			'settings'  => [
				'type'    => 'object',
				'default' => [],
			],
			// The feed's one account (unsaved editor selection).
			'source_id' => [
				'type'    => 'integer',
				'minimum' => 0,
				'default' => 0,
			],
			'feed_id'   => [
				'type'    => 'integer',
				'minimum' => 0,
				'default' => 0,
			],
		];

		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$filtered = apply_filters( 'feednetic/rest/preview_args', $args );
		return is_array( $filtered ) ? $filtered : $args;
	}

	/**
	 * POST /preview — returns rendered HTML for the admin live-preview panel.
	 *
	 * @param  \WP_REST_Request $request Incoming REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function create( \WP_REST_Request $request ) {
		$unknown = KnownParams::check( $request );
		if ( null !== $unknown ) {
			return $unknown;
		}

		$settings = (array) $request->get_param( 'settings' );
		$sourceId = (int) $request->get_param( 'source_id' );
		$feedId   = (int) $request->get_param( 'feed_id' );

		// Always use renderPreview when a source_id is supplied so that unsaved
		// selections (e.g. a newly created draft feed before the first Save) are
		// reflected immediately.  render() requires the sources to be persisted in
		// the DB and returns '' for draft feeds, both of which cause a blank panel.
		/**
		 * Extra context passed to feednetic/render/posts for preview renders
		 * (e.g. unsaved editor state an add-on sent in its own request param).
		 *
		 * @param array<string,mixed> $context
		 * @param \WP_REST_Request    $request
		 */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$context = apply_filters( 'feednetic/preview/context', [], $request );

		if ( $sourceId > 0 ) {
			$html = $this->renderer->renderPreview( $settings, $sourceId, $feedId, $context );
		} elseif ( $feedId > 0 ) {
			$html = $this->renderer->render( $feedId, $settings );
		} else {
			$html = '';
		}

		return new \WP_REST_Response( [ 'html' => $html ], 200 );
	}
}
