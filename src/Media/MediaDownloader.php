<?php
/**
 * Downloads remote media to a local temp file.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Media;

defined( 'ABSPATH' ) || exit;

use Feednetic\Core\Contract\HttpClientInterface;

/**
 * Downloads a remote image URL to a temporary file, validates its MIME type,
 * and enforces a size cap. Callers are responsible for deleting the temp file.
 */
final class MediaDownloader {

	/** @var HttpClientInterface */
	private $http;

	/** @var bool Whether file:// URLs are accepted (dev fixtures only). */
	private $allowLocalFiles;

	/** @var string|null When set, file:// paths must resolve inside this directory. */
	private $localRoot;

	/** Allowed MIME types for downloaded images. */
	private const ALLOWED_MIME_TYPES = [
		'image/jpeg',
		'image/png',
		'image/gif',
		'image/webp',
	];

	/** Maps MIME type to file extension for proper image editor support. */
	private const MIME_EXTENSIONS = [
		'image/jpeg' => '.jpg',
		'image/png'  => '.png',
		'image/gif'  => '.gif',
		'image/webp' => '.webp',
	];

	/** Maximum file size: 10 MB in bytes. */
	private const MAX_SIZE_BYTES = 10485760;

	/**
	 * @param bool        $allowLocalFiles Allow file:// URLs (true only in dev/test environments).
	 * @param string|null $localRoot       Restrict file:// URLs to files inside this directory.
	 */
	public function __construct( HttpClientInterface $http, bool $allowLocalFiles = false, ?string $localRoot = null ) {
		$this->http            = $http;
		$this->allowLocalFiles = $allowLocalFiles;
		$this->localRoot       = null !== $localRoot ? rtrim( (string) realpath( $localRoot ), '/' ) . '/' : null;
	}

	/**
	 * Downloads $url and returns the absolute path to a temporary file.
	 *
	 * @param string $url Remote image URL.
	 * @return string Absolute path to a temporary file (caller must delete it).
	 * @throws \RuntimeException On HTTP failure, size violation, or invalid MIME.
	 */
	public function download( string $url ): string {
		if ( 0 === strpos( $url, 'file://' ) ) {
			if ( ! $this->allowLocalFiles ) {
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
				throw new \RuntimeException( 'file:// URLs are not allowed in this environment.' );
			}
			return $this->downloadLocalFile( substr( $url, 7 ) );
		}

		if ( 0 !== strpos( $url, 'https://' ) ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
				sprintf( 'Media URL must use https://; got: %s', $url )
			);
		}

		$response = $this->http->get( $url );

		if ( ! $response->isSuccessful() ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
				sprintf( 'Failed to download media: HTTP %d for %s', $response->statusCode, $url )
			);
		}

		if ( strlen( $response->body ) > self::MAX_SIZE_BYTES ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
				sprintf( 'Media file exceeds 10 MB size limit: %s', $url )
			);
		}

		return $this->bodyToTmpFile( $response->body, $url );
	}

	/**
	 * Copies a local file to a validated temp file. Used for file:// fixture URLs in dev.
	 *
	 * @throws \RuntimeException
	 */
	private function downloadLocalFile( string $path ): string {
		if ( null !== $this->localRoot ) {
			$real = realpath( $path );
			if ( false === $real || 0 !== strpos( $real, $this->localRoot ) ) {
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
				throw new \RuntimeException( "Local file is outside the allowed directory: $path" );
			}
		}
		if ( ! file_exists( $path ) || ! is_readable( $path ) ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException( "Local fixture file not found or not readable: $path" );
		}

		$size = (int) filesize( $path );
		if ( $size > self::MAX_SIZE_BYTES ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException( "Local file exceeds 10 MB size limit: $path" );
		}

		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		$body = file_get_contents( $path );
		if ( false === $body ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException( "Could not read local file: $path" );
		}

		return $this->bodyToTmpFile( $body, $path );
	}

	/**
	 * Writes raw bytes to a temp file, validates MIME type, and renames with the correct extension.
	 *
	 * @throws \RuntimeException
	 */
	private function bodyToTmpFile( string $body, string $source ): string {
		// wp_tempnam() lives in wp-admin/includes/file.php, which WP-Cron and
		// Action Scheduler requests do not load.
		if ( ! function_exists( 'wp_tempnam' ) ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
		}
		$tmpFile = wp_tempnam( 'feednetic_media_' );
		if ( ! $tmpFile ) {
			throw new \RuntimeException( 'Could not create temporary file for media download.' );
		}

		if ( ! Filesystem::putContents( $tmpFile, $body ) ) {
			wp_delete_file( $tmpFile );
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
				sprintf( 'Could not write media body to temp file: %s', $tmpFile )
			);
		}

		$mime = wp_get_image_mime( $tmpFile );

		if ( ! in_array( $mime, self::ALLOWED_MIME_TYPES, true ) ) {
			wp_delete_file( $tmpFile );
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
				sprintf( 'Invalid or unsupported media MIME type "%s" from %s', (string) $mime, $source )
			);
		}

		// Rename to add the correct extension so wp_get_image_editor() can detect
		// the format by filename (required by some drivers, e.g. ImageMagick).
		$ext     = self::MIME_EXTENSIONS[ (string) $mime ];
		$renamed = $tmpFile . $ext;
		if ( Filesystem::direct()->move( $tmpFile, $renamed, true ) ) {
			return $renamed;
		}

		return $tmpFile;
	}
}
