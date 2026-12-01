<?php
/**
 * Deletes orphaned media files from the uploads/feednetic/ directory.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Media;

defined( 'ABSPATH' ) || exit;

/**
 * Hooks into feednetic/cleanup_done, feednetic/before_source_delete and
 * feednetic/before_posts_delete to remove media files that are no longer
 * referenced in the database. Account avatars (uploads/feednetic/avatars/)
 * are never orphans: a source's avatar folder is deleted only with the source.
 */
final class FileCleanup {

	/**
	 * Registers the cleanup hooks.
	 */
	public function register(): void {
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		add_action( 'feednetic/cleanup_done', [ $this, 'removeOrphanedFiles' ] );
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		add_action( 'feednetic/before_source_delete', [ $this, 'removeSourceDirectory' ] );
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		add_action( 'feednetic/before_posts_delete', [ $this, 'removePostFiles' ] );
	}

	/**
	 * Deletes the local media files (every stored size and format) of the
	 * given posts. Only files inside uploads/feednetic/ are touched.
	 *
	 * @param int[] $postIds Post row ids.
	 */
	public function removePostFiles( array $postIds ): void {
		$postIds = array_values( array_filter( array_map( 'intval', $postIds ) ) );
		if ( empty( $postIds ) ) {
			return;
		}

		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- plugin's own table
		$variantRows = $wpdb->get_col( $wpdb->prepare( "SELECT variants FROM {$wpdb->prefix}feednetic_media WHERE variants IS NOT NULL AND post_id IN (" . implode( ',', array_fill( 0, count( $postIds ), '%d' ) ) . ')', $postIds ) );

		$uploadDir = wp_upload_dir();
		$baseDir   = trailingslashit( wp_normalize_path( $uploadDir['basedir'] ) );
		$ownDir    = $baseDir . 'feednetic/';

		foreach ( $variantRows as $variantJson ) {
			$variantMap = json_decode( (string) $variantJson, true );
			if ( ! is_array( $variantMap ) ) {
				continue;
			}
			foreach ( $variantMap as $widthData ) {
				if ( ! is_array( $widthData ) ) {
					continue;
				}
				foreach ( $widthData as $relativePath ) {
					if ( ! is_string( $relativePath ) || '' === $relativePath || false !== strpos( $relativePath, '..' ) ) {
						continue;
					}
					$path = wp_normalize_path( $baseDir . ltrim( $relativePath, '/' ) );
					if ( 0 === strpos( $path, $ownDir ) && is_file( $path ) ) {
						wp_delete_file( $path );
					}
				}
			}
		}
	}

	/**
	 * Scans uploads/feednetic/ and deletes any file not listed in the variants
	 * column of the feednetic_media table.
	 *
	 * Files modified within the last hour are kept to avoid racing with in-progress
	 * media jobs that write the file before the DB row is updated. index.php guards
	 * are never deleted. DB rows are read in batches of 500 to limit peak memory.
	 */
	public function removeOrphanedFiles(): void {
		$uploadDir    = wp_upload_dir();
		$feedneticDir = trailingslashit( $uploadDir['basedir'] ) . 'feednetic';

		if ( ! is_dir( $feedneticDir ) ) {
			return;
		}

		global $wpdb;

		// Build a set of all absolute paths referenced in the DB, 500 rows at a time.
		$batchSize  = 500;
		$offset     = 0;
		$fetched    = 0;
		$knownPaths = [];
		$uploadBase = trailingslashit( wp_normalize_path( $uploadDir['basedir'] ) );

		do {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- plugin's own table
			$variantRows = $wpdb->get_col(
				$wpdb->prepare(
					"SELECT variants FROM {$wpdb->prefix}feednetic_media WHERE variants IS NOT NULL LIMIT %d OFFSET %d",
					$batchSize,
					$offset
				)
			);

			foreach ( $variantRows as $variantJson ) {
				$variantMap = json_decode( (string) $variantJson, true );
				if ( ! is_array( $variantMap ) ) {
					continue;
				}
				foreach ( $variantMap as $widthData ) {
					if ( ! is_array( $widthData ) ) {
						continue;
					}
					foreach ( $widthData as $relativePath ) {
						if ( is_string( $relativePath ) && '' !== $relativePath ) {
							$knownPaths[] = wp_normalize_path( $uploadBase . $relativePath );
						}
					}
				}
			}

			$offset += $batchSize;
			$fetched = count( $variantRows );
		} while ( $fetched === $batchSize );

		$knownSet    = array_flip( $knownPaths );
		$graceExpiry = time() - 3600;
		$avatarsDir  = trailingslashit( wp_normalize_path( $feedneticDir ) ) . 'avatars/';

		$iterator = new \RecursiveIteratorIterator(
			new \RecursiveDirectoryIterator( $feedneticDir, \RecursiveDirectoryIterator::SKIP_DOTS )
		);

		foreach ( $iterator as $file ) {
			if ( ! $file->isFile() ) {
				continue;
			}

			// Never delete directory-guard files.
			if ( 'index.php' === $file->getFilename() ) {
				continue;
			}

			// Grace period: a media job may still be writing this file.
			if ( filemtime( $file->getPathname() ) > $graceExpiry ) {
				continue;
			}

			$absPath = wp_normalize_path( $file->getPathname() );
			// Account avatars are not media rows: they belong to their source
			// and go only with it (removeSourceDirectory).
			if ( 0 === strpos( $absPath, $avatarsDir ) ) {
				continue;
			}
			if ( ! isset( $knownSet[ $absPath ] ) ) {
				wp_delete_file( $file->getPathname() );
			}
		}
	}

	/**
	 * Deletes a deleted source's folders: uploads/feednetic/{sourceId}/ (media)
	 * and uploads/feednetic/avatars/{sourceId}/ (its avatar).
	 *
	 * @param int $sourceId Source row primary key.
	 */
	public function removeSourceDirectory( int $sourceId ): void {
		$uploadDir = wp_upload_dir();
		$base      = trailingslashit( $uploadDir['basedir'] ) . 'feednetic/';

		// Its media folder and its avatar folder. Our own folders under
		// uploads/feednetic/: the direct filesystem class needs no credentials
		// (also in cron) and removes them recursively.
		foreach ( [ $base . $sourceId, $base . 'avatars/' . $sourceId ] as $dir ) {
			if ( $sourceId > 0 && is_dir( $dir ) ) {
				Filesystem::direct()->rmdir( $dir, true );
			}
		}
	}
}
