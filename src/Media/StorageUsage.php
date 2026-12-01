<?php
/**
 * Disk usage of the local media cache.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Media;

defined( 'ABSPATH' ) || exit;

/**
 * Sums the size of every file under uploads/feednetic/.
 */
final class StorageUsage {

	/**
	 * Returns the total size in bytes of the media cache folder (0 when it does not exist).
	 */
	public function bytes(): int {
		$uploadDir = wp_upload_dir();
		$feedPath  = trailingslashit( (string) $uploadDir['basedir'] ) . 'feednetic/';

		if ( ! is_dir( $feedPath ) ) {
			return 0;
		}

		$total = 0;
		$iter  = new \RecursiveIteratorIterator(
			new \RecursiveDirectoryIterator( $feedPath, \FilesystemIterator::SKIP_DOTS )
		);
		foreach ( $iter as $file ) {
			if ( $file->isFile() ) {
				$total += (int) $file->getSize();
			}
		}
		return $total;
	}
}
