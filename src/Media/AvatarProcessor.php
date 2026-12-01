<?php
/**
 * Avatar downloader and resizer.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Media;

defined( 'ABSPATH' ) || exit;

/**
 * Downloads a network avatar image and produces 96 px + 192 px local variants.
 *
 * Returns the path of the 96 px variant relative to the uploads base dir,
 * or null on any failure. Only HTTPS URLs are accepted.
 *
 * Never renders or returns the original CDN URL.
 */
final class AvatarProcessor {

	/** @var MediaDownloader */
	private $downloader;

	/** @var ImageProcessor */
	private $imageProcessor;

	public function __construct( MediaDownloader $downloader, ImageProcessor $imageProcessor ) {
		$this->downloader     = $downloader;
		$this->imageProcessor = $imageProcessor;
	}

	/**
	 * Downloads $url and stores WebP/PNG variants under
	 * uploads/feednetic/avatars/{sourceId}/ via the standard media pipeline.
	 *
	 * Returns the path of the smallest produced variant relative to the uploads
	 * base dir (suitable for storing as avatar_path in the sources table), or
	 * null on any failure.
	 *
	 * @param  int    $sourceId Source primary key (used to partition storage).
	 * @param  string $url      HTTPS URL of the network avatar image.
	 * @return string|null Relative path (from uploads base) of the smallest variant, or null.
	 */
	public function process( int $sourceId, string $url ): ?string {
		if ( strncmp( $url, 'https://', 8 ) !== 0 ) {
			return null;
		}

		$uploadDir = wp_upload_dir();
		$baseDir   = trailingslashit( (string) $uploadDir['basedir'] );
		$avatarDir = $baseDir . 'feednetic/avatars/' . $sourceId . '/';

		if ( ! wp_mkdir_p( $avatarDir ) ) {
			return null;
		}

		try {
			$tmpFile = $this->downloader->download( $url );
		} catch ( \RuntimeException $e ) {
			unset( $e );
			return null;
		}

		try {
			$variants = $this->imageProcessor->createVariants( $tmpFile, $avatarDir, 'avatar' );
		} catch ( \RuntimeException $e ) {
			unset( $e );
			wp_delete_file( $tmpFile );
			return null;
		}

		wp_delete_file( $tmpFile );

		if ( empty( $variants ) ) {
			return null;
		}

		// Find the smallest width variant's WebP path (or first available fallback).
		$smallestPath = null;
		$smallestSize = PHP_INT_MAX;
		foreach ( $variants as $sizeKey => $formats ) {
			$width = (int) $sizeKey;
			if ( $width < $smallestSize ) {
				$smallestSize = $width;
				$path         = $formats['webp'] ?? reset( $formats );
				if ( is_string( $path ) ) {
					$smallestPath = $path;
				}
			}
		}

		if ( null === $smallestPath ) {
			return null;
		}

		$rel = str_replace( $baseDir, '', $smallestPath );

		return ltrim( $rel, '/' );
	}
}
