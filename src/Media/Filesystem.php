<?php
/**
 * WordPress filesystem access for Feednetic's own files.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Media;

defined( 'ABSPATH' ) || exit;

/**
 * Feednetic only touches files it created itself — temporary downloads and
 * uploads/feednetic/ — so it uses WordPress's direct filesystem class, which
 * works without FTP credentials (background jobs run in cron).
 */
final class Filesystem {

	/** @var \WP_Filesystem_Direct|null */
	private static $direct = null;

	public static function direct(): \WP_Filesystem_Direct {
		if ( null === self::$direct ) {
			require_once ABSPATH . 'wp-admin/includes/class-wp-filesystem-base.php';
			require_once ABSPATH . 'wp-admin/includes/class-wp-filesystem-direct.php';
			self::$direct = new \WP_Filesystem_Direct( null );
		}
		return self::$direct;
	}

	/**
	 * Writes $contents to $file through WP_Filesystem_Direct::put_contents()
	 * with FS_CHMOD_FILE permissions.
	 */
	public static function putContents( string $file, string $contents ): bool {
		return self::direct()->put_contents( $file, $contents, self::fileMode() );
	}

	/**
	 * FS_CHMOD_FILE. When WP_Filesystem() has not run (background jobs never
	 * call it), the constant is not defined yet: the same value is computed
	 * the way WordPress computes it, without defining the core constant.
	 */
	public static function fileMode(): int {
		return defined( 'FS_CHMOD_FILE' )
			? (int) constant( 'FS_CHMOD_FILE' )
			: ( fileperms( ABSPATH . 'index.php' ) & 0777 | 0644 );
	}
}
