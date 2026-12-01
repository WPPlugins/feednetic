<?php
/**
 * Job: daily cleanup of orphaned posts and media.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Jobs;

defined( 'ABSPATH' ) || exit;

use Feednetic\Core\Contract\LoggerInterface;
use Feednetic\Integration\PlacementRegistry;
use Feednetic\Media\StorageUsage;
use Feednetic\Repository\PostRepository;
use Feednetic\Repository\SourceStatsRepository;

/**
 * Removes posts whose source is no longer attached to any feed, orphaned
 * media rows whose post has already been deleted, and posts exceeding the
 * per-source retention limit.
 *
 * Media file deletion (uploads/feednetic/) is handled in Step 5 via the
 * feednetic/cleanup_done action hook.
 *
 * Registered on the feednetic/cleanup action hook.
 */
final class CleanupJob {

	/** @var PostRepository */
	private $postRepo;

	/** @var SourceStatsRepository */
	private $statsRepo;

	/** @var LoggerInterface */
	private $logger;

	/** @var PlacementRegistry */
	private $placements;

	public function __construct( PostRepository $postRepo, SourceStatsRepository $statsRepo, LoggerInterface $logger, PlacementRegistry $placements ) {
		$this->postRepo   = $postRepo;
		$this->statsRepo  = $statsRepo;
		$this->logger     = $logger;
		$this->placements = $placements;
	}

	/**
	 * Registers the WordPress action hook.
	 */
	public function register(): void {
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- slash-namespaced hook per project convention
		add_action( 'feednetic/cleanup', [ $this, 'handle' ] );
	}

	public function handle(): void {
		global $wpdb;

		// Remove posts whose source has been deleted from the sources table entirely.
		// Posts for sources that exist but are not yet assigned to any feed are kept —
		// removing them would cause data loss for newly-connected or unassigned sources.
		// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared,WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$deletedPosts = (int) $wpdb->query(
			"DELETE p FROM `{$wpdb->prefix}feednetic_posts` p
			WHERE NOT EXISTS (
				SELECT 1 FROM `{$wpdb->prefix}feednetic_sources` s
				WHERE s.id = p.source_id
			)"
		);

		// Remove orphaned media rows (referencing posts that no longer exist).
		// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared,WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$deletedMedia = (int) $wpdb->query(
			"DELETE m FROM `{$wpdb->prefix}feednetic_media` m
			WHERE NOT EXISTS (
				SELECT 1 FROM `{$wpdb->prefix}feednetic_posts` p
				WHERE p.id = m.post_id
			)"
		);

		// Prune each source to the configured retention limit.
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$maxPosts = (int) apply_filters( 'feednetic/max_posts_per_source', 200 );
		// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		$sourceIds   = $wpdb->get_col( "SELECT id FROM `{$wpdb->prefix}feednetic_sources`" );
		$prunedPosts = 0;
		foreach ( $sourceIds as $sourceId ) {
			$prunedPosts += $this->postRepo->pruneBySource( (int) $sourceId, 'timeline', $maxPosts );
		}

		$prunedStats = $this->statsRepo->pruneOld();

		// Backfill placement registry for any feeds not yet recorded at render time.
		$this->placements->backfill();

		// Recompute total bytes in uploads/feednetic/ and cache in an option.
		$mediaBytes = ( new StorageUsage() )->bytes();
		update_option( 'feednetic_media_bytes', $mediaBytes, false );

		$this->logger->info(
			'Cleanup complete',
			[
				'deleted_posts'      => $deletedPosts,
				'deleted_media_rows' => $deletedMedia,
				'pruned_posts'       => $prunedPosts,
				'pruned_stats_rows'  => $prunedStats,
				'media_bytes'        => $mediaBytes,
			]
		);

		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		do_action( 'feednetic/cleanup_done' );
	}
}
