<?php
/**
 * Feed placement registry.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * Tracks which WP posts/pages each feed has been rendered on.
 *
 * Placements are recorded at render time via record() and stored in a single
 * wp_options entry. A one-time backfill() scans post_content for existing
 * embeds and is called from CleanupJob so the initial state is populated
 * without requiring every page to be visited first.
 */
final class PlacementRegistry {

	private const OPTION = 'feednetic_placements';

	/**
	 * Records that feed $feedId was rendered on WP post/page $pageId.
	 * No-ops when either ID is <= 0 (preview context, headless template part,
	 * or a REST/CLI request where get_the_ID() returns 0).
	 */
	public function record( int $feedId, int $pageId ): void {
		if ( $feedId <= 0 || $pageId <= 0 ) {
			return;
		}
		$map = $this->load();
		$key = $feedId;
		if ( ! isset( $map[ $key ] ) ) {
			$map[ $key ] = [];
		}
		if ( in_array( $pageId, $map[ $key ], true ) ) {
			return;
		}
		$map[ $key ][] = $pageId;
		update_option( self::OPTION, wp_json_encode( $map ), false );
	}

	/**
	 * Returns the WP post IDs on which feed $feedId has been rendered.
	 *
	 * @return int[]
	 */
	public function getForFeed( int $feedId ): array {
		return array_map( 'intval', $this->load()[ $feedId ] ?? [] );
	}

	/**
	 * Returns the published WP posts/pages that embed feed $feedId.
	 *
	 * @return array<int,array{post_id:int,title:string,url:string}>
	 */
	public function getPublishedPlacements( int $feedId ): array {
		$placements = [];
		foreach ( $this->getForFeed( $feedId ) as $pageId ) {
			$post = get_post( $pageId );
			if ( ! $post || 'publish' !== $post->post_status ) {
				continue;
			}
			$placements[] = [
				'post_id' => $pageId,
				'title'   => $post->post_title,
				'url'     => (string) get_permalink( $pageId ),
			];
		}
		return $placements;
	}

	/**
	 * One-time backfill: scans published post_content for the feednetic
	 * shortcode and Gutenberg block attribute, then merges any missing entries
	 * into the registry. Idempotent; safe to run on every CleanupJob run.
	 *
	 * Pattern rules:
	 *   - Shortcode: [feednetic id="N"] or [feednetic id='N']
	 *   - Block: post_content contains both "wp:feednetic/feed" and "feedId":N
	 */
	public function backfill(): void {
		global $wpdb;

		// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		$feedIds = $wpdb->get_col( "SELECT id FROM `{$wpdb->prefix}feednetic_feeds`" );
		if ( ! is_array( $feedIds ) || empty( $feedIds ) ) {
			return;
		}

		$map     = $this->load();
		$changed = false;

		foreach ( $feedIds as $fid ) {
			$feedId = (int) $fid;
			$idStr  = (string) $feedId;
			$key    = $feedId;

			$shortcode1 = '%' . $wpdb->esc_like( '[feednetic id="' . $idStr . '"]' ) . '%';
			$shortcode2 = '%' . $wpdb->esc_like( "[feednetic id='" . $idStr . "']" ) . '%';
			$blockAttr  = '%' . $wpdb->esc_like( '"feedId":' . $idStr ) . '%';
			$blockHead  = '%' . $wpdb->esc_like( 'wp:feednetic/feed' ) . '%';
			$blockAttr2 = '%' . $wpdb->esc_like( '"feedId": ' . $idStr ) . '%';

			$ids = [];

			// Shortcode matches.
			foreach ( [ $shortcode1, $shortcode2 ] as $pattern ) {
				// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
				$rows = $wpdb->get_col(
					$wpdb->prepare(
						"SELECT ID FROM {$wpdb->posts}
						WHERE post_status = 'publish'
						AND post_content LIKE %s",
						$pattern
					)
				);
				if ( is_array( $rows ) ) {
					foreach ( $rows as $id ) {
						$ids[] = (int) $id;
					}
				}
			}

			// Block matches: must contain the block comment AND the feedId attribute.
			foreach ( [ $blockAttr, $blockAttr2 ] as $attrPattern ) {
				// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
				$rows = $wpdb->get_col(
					$wpdb->prepare(
						"SELECT ID FROM {$wpdb->posts}
						WHERE post_status = 'publish'
						AND post_content LIKE %s
						AND post_content LIKE %s",
						$blockHead,
						$attrPattern
					)
				);
				if ( is_array( $rows ) ) {
					foreach ( $rows as $id ) {
						$ids[] = (int) $id;
					}
				}
			}

			if ( empty( $ids ) ) {
				continue;
			}

			$existing = array_map( 'intval', $map[ $key ] ?? [] );
			$merged   = array_values( array_unique( array_merge( $existing, $ids ) ) );
			sort( $merged );
			if ( $merged !== $existing ) {
				$map[ $key ] = $merged;
				$changed     = true;
			}
		}

		if ( $changed ) {
			update_option( self::OPTION, wp_json_encode( $map ), false );
		}
	}

	/**
	 * Feed ID → page IDs. JSON object keys decode to int keys.
	 *
	 * @return array<int,int[]>
	 */
	private function load(): array {
		$raw  = get_option( self::OPTION, '{}' );
		$data = json_decode( (string) $raw, true );
		return is_array( $data ) ? $data : [];
	}
}
