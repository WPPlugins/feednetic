<?php
/**
 * The locally stored avatar of a connected account.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Media;

defined( 'ABSPATH' ) || exit;

/**
 * Avatars live in uploads/feednetic/avatars/{sourceId}/ (AvatarProcessor);
 * sources.avatar_path points to one of them. They are kept for as long as the
 * source exists (FileCleanup never treats them as orphans).
 *
 * url() returns the avatar's URL only when the file is really there. When the
 * row points to a file that is missing, it returns '' (callers show the
 * initials instead of a broken image) and fires feednetic/avatar_missing once
 * per source and request, which queues a profile refresh that downloads it
 * again (in the background — never a network call during the request).
 */
final class AvatarFile {

	/** Avatars folder, relative to the uploads base. */
	public const DIR = 'feednetic/avatars/';

	/** @var array<int,bool> Sources already reported missing in this request. */
	private static $reported = [];

	/**
	 * Absolute path of a stored avatar_path, or '' when it is empty or points
	 * outside the avatars folder.
	 */
	public static function path( ?string $avatarPath ): string {
		$relative = ltrim( (string) $avatarPath, '/' );
		if ( '' === $relative || false !== strpos( $relative, '..' ) || 0 !== strpos( $relative, self::DIR ) ) {
			return '';
		}
		$uploadDir = wp_upload_dir();
		return trailingslashit( wp_normalize_path( (string) $uploadDir['basedir'] ) ) . $relative;
	}

	/**
	 * Whether the row points to an avatar file that is missing on disk
	 * (false when the row has no avatar at all).
	 *
	 * @param array<string,mixed> $source Source row.
	 */
	public static function isMissing( array $source ): bool {
		$avatarPath = (string) ( $source['avatar_path'] ?? '' );
		if ( '' === trim( $avatarPath ) ) {
			return false;
		}
		$path = self::path( $avatarPath );
		return '' === $path || ! is_file( $path );
	}

	/**
	 * Local URL of the account's avatar, or '' when there is none or its file
	 * is missing (then feednetic/avatar_missing fires, once per source).
	 *
	 * @param array<string,mixed> $source Source row (id or source_id, avatar_path).
	 */
	public static function url( array $source ): string {
		$avatarPath = (string) ( $source['avatar_path'] ?? '' );
		if ( '' === trim( $avatarPath ) ) {
			return '';
		}
		if ( self::isMissing( $source ) ) {
			$sourceId = (int) ( $source['id'] ?? $source['source_id'] ?? 0 );
			if ( $sourceId > 0 && empty( self::$reported[ $sourceId ] ) ) {
				self::$reported[ $sourceId ] = true;
				/**
				 * Fires when a source's stored avatar file is missing on disk.
				 *
				 * @param int $sourceId Source row id.
				 */
				// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
				do_action( 'feednetic/avatar_missing', $sourceId );
			}
			return '';
		}
		$uploadDir = wp_upload_dir();
		return trailingslashit( (string) $uploadDir['baseurl'] ) . ltrim( $avatarPath, '/' );
	}
}
