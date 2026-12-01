<?php
/**
 * Orchestrates the full media processing pipeline for one media row.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Media;

defined( 'ABSPATH' ) || exit;

use Feednetic\Repository\MediaRepository;

/**
 * Downloads a remote media file, creates local variants, and updates the DB row.
 */
final class MediaProcessor {

	/** @var MediaDownloader */
	private $downloader;

	/** @var ImageProcessor */
	private $imageProcessor;

	/** @var MediaRepository */
	private $mediaRepo;

	public function __construct(
		MediaDownloader $downloader,
		ImageProcessor $imageProcessor,
		MediaRepository $mediaRepo
	) {
		$this->downloader     = $downloader;
		$this->imageProcessor = $imageProcessor;
		$this->mediaRepo      = $mediaRepo;
	}

	/**
	 * Downloads the remote URL, processes the file, then deletes the temp file.
	 *
	 * @param int    $sourceId   Source row primary key (for directory partitioning).
	 * @param int    $mediaId    Media row primary key.
	 * @param string $originalUrl Remote CDN URL to download.
	 * @throws \RuntimeException Propagates any download or processing error.
	 */
	public function process( int $sourceId, int $mediaId, string $originalUrl ): void {
		$tmpFile = $this->downloader->download( $originalUrl );

		try {
			$this->processFile( $tmpFile, $sourceId, $mediaId );
		} finally {
			wp_delete_file( $tmpFile );
		}
	}

	/**
	 * Creates variants from a local file path and marks the media row done.
	 *
	 * Public to allow testing with a pre-existing local file (e.g. a test JPEG).
	 *
	 * @param string $localPath Absolute path to the source image on disk.
	 * @param int    $sourceId  Source row primary key.
	 * @param int    $mediaId   Media row primary key.
	 * @throws \RuntimeException If no variants could be created.
	 */
	public function processFile( string $localPath, int $sourceId, int $mediaId ): void {
		$uploadBase   = trailingslashit( wp_upload_dir()['basedir'] );
		$feedneticDir = $uploadBase . 'feednetic';
		$destDir      = trailingslashit( $feedneticDir ) . $sourceId . '/';
		wp_mkdir_p( $destDir );

		// Write index.php guards so web servers can't list directory contents.
		foreach ( [ $feedneticDir . '/index.php', $destDir . 'index.php' ] as $guard ) {
			if ( ! file_exists( $guard ) ) {
				Filesystem::putContents( $guard, '<?php // Silence is golden.' );
			}
		}

		$variants = $this->imageProcessor->createVariants( $localPath, $destDir, (string) $mediaId );

		if ( empty( $variants ) ) {
			$errMsg = sprintf( 'No variants were created for media %d (source %d).', $mediaId, $sourceId );
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException( $errMsg );
		}

		// Retrieve original dimensions from the source file.
		$width  = null;
		$height = null;
		$editor = wp_get_image_editor( $localPath );
		if ( ! is_wp_error( $editor ) ) {
			$size   = $editor->get_size();
			$width  = (int) $size['width'];
			$height = (int) $size['height'];
		}

		$this->mediaRepo->markDone( $mediaId, $variants, $width, $height );
	}
}
