<?php
/**
 * Creates resized WebP + original-format variants from a local image file.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Media;

defined( 'ABSPATH' ) || exit;

/**
 * Uses wp_get_image_editor() to produce width variants (320/640/1080 plus the
 * original width as the largest cap) in WebP and the source's native format.
 *
 * No upscaling: widths larger than the original are skipped. The original
 * width is always included as the largest variant. Each size entry records the
 * actual pixel dimensions so the renderer can emit width/height attributes.
 */
final class ImageProcessor {

	/** Standard variant widths to generate (narrower-first). */
	private const WIDTHS = [ 320, 640, 1080 ];

	/** Maps MIME type → file extension for the non-WebP fallback. */
	private const MIME_TO_EXT = [
		'image/jpeg' => 'jpg',
		'image/png'  => 'png',
		'image/gif'  => 'gif',
		'image/webp' => 'webp',
	];

	/**
	 * Creates width variants of the image at $srcPath into $destDir.
	 *
	 * Rules:
	 * - Standard widths larger than the original are skipped (no upscaling).
	 * - The original pixel width is always included as the largest variant.
	 * - The non-WebP fallback uses the source format (PNG → PNG, JPEG → JPEG).
	 * - Each entry includes 'width' and 'height' for the resized dimensions.
	 *
	 * @param string $srcPath Absolute path to the source image file.
	 * @param string $destDir Absolute path to the destination directory (must exist).
	 * @param string $prefix  Filename prefix, typically the media row ID.
	 * @return array<string,array<string,mixed>> Keyed by width string; each value
	 *         contains 'width' (int), 'height' (int), and optionally 'webp' and/or
	 *         the native-format key (e.g. 'jpg', 'png') holding relative upload paths.
	 * @throws \RuntimeException If the image editor cannot be initialised.
	 */
	public function createVariants( string $srcPath, string $destDir, string $prefix ): array {
		// Probe the original image once to get dimensions and MIME type.
		$probeEditor = wp_get_image_editor( $srcPath );
		if ( is_wp_error( $probeEditor ) ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException( 'wp_get_image_editor failed: ' . $probeEditor->get_error_message() );
		}
		$origSize  = $probeEditor->get_size();
		$origWidth = (int) $origSize['width'];

		// Detect the native MIME type for the non-WebP fallback.
		$srcMime      = (string) wp_get_image_mime( $srcPath );
		$fallbackMime = isset( self::MIME_TO_EXT[ $srcMime ] ) ? $srcMime : 'image/jpeg';
		$fallbackExt  = self::MIME_TO_EXT[ $fallbackMime ];

		// Build target widths: keep standard widths ≤ original; always include original.
		$targetWidths = array_filter(
			self::WIDTHS,
			static function ( int $w ) use ( $origWidth ): bool {
				return $w <= $origWidth;
			}
		);
		$targetWidths = array_values( $targetWidths );
		if ( ! in_array( $origWidth, $targetWidths, true ) ) {
			$targetWidths[] = $origWidth;
		}
		sort( $targetWidths );

		$supportsWebp = wp_image_editor_supports( [ 'mime_type' => 'image/webp' ] );
		$uploadBase   = trailingslashit( wp_normalize_path( (string) wp_upload_dir()['basedir'] ) );

		/** @var array<string,array<string,mixed>> $variants */
		$variants = [];

		foreach ( $targetWidths as $width ) {
			$editor = wp_get_image_editor( $srcPath );
			if ( is_wp_error( $editor ) ) {
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
				throw new \RuntimeException( 'wp_get_image_editor failed: ' . $editor->get_error_message() );
			}

			$editor->resize( $width, null, false );

			// Capture actual post-resize dimensions.
			$actualSize = $editor->get_size();

			/** @var array<string,mixed> $widthEntry */
			$widthEntry = [
				'width'  => (int) $actualSize['width'],
				'height' => (int) $actualSize['height'],
			];

			// ── WebP variant ──────────────────────────────────────────────────
			if ( $supportsWebp ) {
				$webpDest = $destDir . $prefix . '_' . $width . '.webp';
				$saved    = $editor->save( $webpDest, 'image/webp' );
				if ( ! is_wp_error( $saved ) ) {
					$widthEntry['webp'] = $this->toRelativePath( (string) $saved['path'], $uploadBase );
				}
			}

			// ── Native-format fallback ────────────────────────────────────────
			$fallbackDest = $destDir . $prefix . '_' . $width . '.' . $fallbackExt;
			$saved        = $editor->save( $fallbackDest, $fallbackMime );
			if ( ! is_wp_error( $saved ) ) {
				$widthEntry[ $fallbackExt ] = $this->toRelativePath( (string) $saved['path'], $uploadBase );
			}

			$hasFile = isset( $widthEntry['webp'] ) || isset( $widthEntry[ $fallbackExt ] );
			if ( $hasFile ) {
				$variants[ (string) $width ] = $widthEntry;
			}
		}

		return $variants;
	}

	/**
	 * Converts an absolute path under the uploads basedir to a relative path.
	 */
	private function toRelativePath( string $absolutePath, string $uploadBase ): string {
		$normalised = wp_normalize_path( $absolutePath );
		return ltrim( str_replace( $uploadBase, '', $normalised ), '/' );
	}
}
