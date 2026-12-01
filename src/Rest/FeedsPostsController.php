<?php
/**
 * REST controller: public feed posts (load more).
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Rest;

defined( 'ABSPATH' ) || exit;

use Feednetic\Render\FeedRenderer;
use Feednetic\Repository\FeedRepository;

/**
 * GET feednetic/v1/feeds/{id}/posts — returns rendered HTML for a page of posts.
 * Public; no authentication required. Only serves published feeds.
 */
final class FeedsPostsController {

	/** @var FeedRepository */
	private $feeds;

	/** @var FeedRenderer */
	private $renderer;

	public function __construct( FeedRepository $feeds, FeedRenderer $renderer ) {
		$this->feeds    = $feeds;
		$this->renderer = $renderer;
	}

	public function register(): void {
		add_action( 'rest_api_init', [ $this, 'registerRoutes' ] );
	}

	public function registerRoutes(): void {
		register_rest_route(
			'feednetic/v1',
			'/feeds/(?P<id>[\d]+)/posts',
			[
				'methods'             => 'GET',
				'callback'            => [ $this, 'getItems' ],
				'permission_callback' => '__return_true',
				'args'                => [
					'id'       => [
						'type'     => 'integer',
						'minimum'  => 1,
						'required' => true,
					],
					// Rows already shown: next_offset of the initial render or of
					// the previous step. Preferred over page.
					'offset'   => [
						'type'    => 'integer',
						'minimum' => 0,
					],
					// Legacy paging (offset = (page − 1) × per_page).
					'page'     => [
						'type'    => 'integer',
						'minimum' => 1,
						'default' => 1,
					],
					// Default: the feed's "Number of posts".
					'per_page' => [
						'type'    => 'integer',
						'minimum' => 1,
						'maximum' => 50,
					],
				],
			]
		);
	}

	/**
	 * @param  \WP_REST_Request $request
	 * @return \WP_REST_Response
	 */
	public function getItems( \WP_REST_Request $request ): \WP_REST_Response {
		$feedId  = (int) $request['id'];
		$page    = (int) $request->get_param( 'page' );
		$perPage = (int) $request->get_param( 'per_page' );

		$feed = $this->feeds->findById( $feedId );
		if ( null === $feed || 'publish' !== (string) $feed['status'] ) {
			return new \WP_REST_Response(
				[
					'code'    => 'not_found',
					'message' => 'Feed not found.',
				],
				404
			);
		}

		if ( $perPage < 1 ) {
			// Same step as the initial render: the feed's "Number of posts".
			$stored  = json_decode( (string) ( $feed['settings'] ?? '{}' ), true );
			$perPage = max( 1, (int) ( is_array( $stored ) ? ( $stored['count'] ?? 12 ) : 12 ) );
		}
		$offset = null !== $request->get_param( 'offset' )
			? (int) $request->get_param( 'offset' )
			: ( $page - 1 ) * $perPage;
		$result = $this->renderer->renderItems( $feedId, $perPage, $offset );

		return new \WP_REST_Response(
			[
				'html'        => $result['html'],
				'has_more'    => $result['has_more'],
				'next_offset' => $result['next_offset'],
			]
		);
	}
}
