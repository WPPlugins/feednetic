<?php
/**
 * REST controller: media retry.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Rest;

defined( 'ABSPATH' ) || exit;

use Feednetic\Jobs\Scheduler;
use Feednetic\Repository\MediaRepository;

/**
 * POST /media/retry-failed — resets failed media items to pending and re-queues their posts.
 *
 * Admin-only.
 */
final class MediaRetryController {

	private const NAMESPACE = 'feednetic/v1';

	/** @var MediaRepository */
	private $media;

	/** @var Scheduler */
	private $scheduler;

	public function __construct( MediaRepository $media, Scheduler $scheduler ) {
		$this->media     = $media;
		$this->scheduler = $scheduler;
	}

	public function register(): void {
		add_action( 'rest_api_init', [ $this, 'registerRoutes' ] );
	}

	public function registerRoutes(): void {
		register_rest_route(
			self::NAMESPACE,
			'/media/retry-failed',
			[
				'methods'             => 'POST',
				'callback'            => [ $this, 'retryFailed' ],
				'permission_callback' => [ Permissions::class, 'adminOnly' ],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/media/redownload-all',
			[
				'methods'             => 'POST',
				'callback'            => [ $this, 'redownloadAll' ],
				'permission_callback' => [ Permissions::class, 'adminOnly' ],
			]
		);
	}

	/**
	 * POST /media/retry-failed
	 *
	 * @param  \WP_REST_Request $request Incoming REST request.
	 * @return \WP_REST_Response
	 */
	public function retryFailed( \WP_REST_Request $request ): \WP_REST_Response { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found
		$reset = $this->media->resetFailed();

		// Re-enqueue ProcessMedia jobs for all posts that now have pending media.
		// PostRepository doesn't have a method for this directly; iterate via media rows.
		// The simplest safe approach: enqueue a ProcessMedia job for every post that
		// had at least one failed row (now pending). We accept that some may already
		// have a pending job; as_enqueue_async_action is idempotent.
		global $wpdb;
		// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		$postIds = $wpdb->get_col(
			"SELECT DISTINCT post_id FROM {$wpdb->prefix}feednetic_media WHERE status = 'pending'" // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		);

		foreach ( $postIds as $postId ) {
			$this->scheduler->enqueueProcessMedia( (int) $postId );
		}

		return new \WP_REST_Response(
			[
				'reset'    => $reset,
				'enqueued' => count( $postIds ),
			],
			200
		);
	}

	/**
	 * POST /media/redownload-all
	 *
	 * Resets ALL done and failed media to pending and re-queues them.
	 *
	 * @param  \WP_REST_Request $request Incoming REST request.
	 * @return \WP_REST_Response
	 */
	public function redownloadAll( \WP_REST_Request $request ): \WP_REST_Response { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found
		$reset = $this->media->resetAll();

		global $wpdb;
		// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		$postIds = $wpdb->get_col(
			"SELECT DISTINCT post_id FROM {$wpdb->prefix}feednetic_media WHERE status = 'pending'" // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		);

		foreach ( $postIds as $postId ) {
			$this->scheduler->enqueueProcessMedia( (int) $postId );
		}

		return new \WP_REST_Response(
			[
				'reset'    => $reset,
				'enqueued' => count( $postIds ),
			],
			200
		);
	}
}
