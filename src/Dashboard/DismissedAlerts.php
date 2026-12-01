<?php
/**
 * Per-user store of dismissed dashboard alerts.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Dashboard;

defined( 'ABSPATH' ) || exit;

/**
 * Keeps the keys of the info alerts ("feed_not_placed:12", "feed_empty:12") a user
 * dismissed on the dashboard, in user meta `feednetic_dismissed_alerts`.
 *
 * The value is a map of blog id → list of keys, so one user on a multisite network
 * keeps separate dismissals per site (feed ids repeat across sites) while the meta
 * key itself still matches the `feednetic_%` pattern uninstall deletes.
 *
 * A dismissal lasts only while its condition lasts: {@see self::prune()} drops every
 * key whose alert is no longer raised, so the alert comes back if the condition
 * clears and later happens again. Errors and warnings are never dismissible.
 */
final class DismissedAlerts {

	public const META_KEY = 'feednetic_dismissed_alerts';

	/** Alert types a user may dismiss (info severity). */
	public const DISMISSIBLE_TYPES = [ 'feed_not_placed', 'feed_empty' ];

	/** Upper bound on stored keys per site, so the meta row cannot grow without limit. */
	private const MAX_KEYS = 1000;

	/** Key format: "<dismissible type>:<positive id>". */
	public static function isDismissibleKey( string $key ): bool {
		$parts = explode( ':', $key );
		return 2 === count( $parts )
			&& in_array( $parts[0], self::DISMISSIBLE_TYPES, true )
			&& 1 === preg_match( '/^[1-9][0-9]{0,18}$/', $parts[1] );
	}

	/**
	 * Keys dismissed by the user on the current site.
	 *
	 * @return string[]
	 */
	public static function get( int $userId ): array {
		$all  = self::all( $userId );
		$keys = $all[ get_current_blog_id() ] ?? [];
		return array_values( array_filter( $keys, [ self::class, 'isDismissibleKey' ] ) );
	}

	/**
	 * Adds keys for the user on the current site. Invalid keys are ignored.
	 *
	 * @param  string[] $keys Keys to add.
	 * @return string[] Keys stored after the change.
	 */
	public static function add( int $userId, array $keys ): array {
		$merged = self::get( $userId );
		foreach ( $keys as $key ) {
			$key = (string) $key;
			if ( self::isDismissibleKey( $key ) && ! in_array( $key, $merged, true ) ) {
				$merged[] = $key;
			}
		}
		$merged = array_slice( $merged, -self::MAX_KEYS );
		self::store( $userId, $merged );
		return $merged;
	}

	/**
	 * Drops dismissed keys whose alert is no longer raised, then returns the rest.
	 *
	 * @param  string[] $activeKeys Keys of every info alert currently raised.
	 * @return string[] Dismissed keys still in effect.
	 */
	public static function prune( int $userId, array $activeKeys ): array {
		$current = self::get( $userId );
		$kept    = array_values( array_intersect( $current, $activeKeys ) );
		if ( count( $kept ) !== count( $current ) ) {
			self::store( $userId, $kept );
		}
		return $kept;
	}

	/**
	 * @return array<int,string[]>
	 */
	private static function all( int $userId ): array {
		if ( $userId <= 0 ) {
			return [];
		}
		$value = get_user_meta( $userId, self::META_KEY, true );
		if ( ! is_array( $value ) ) {
			return [];
		}
		$out = [];
		foreach ( $value as $blogId => $keys ) {
			if ( is_array( $keys ) ) {
				$out[ (int) $blogId ] = array_map( 'strval', $keys );
			}
		}
		return $out;
	}

	/**
	 * @param string[] $keys Keys for the current site.
	 */
	private static function store( int $userId, array $keys ): void {
		if ( $userId <= 0 ) {
			return;
		}
		$all    = self::all( $userId );
		$blogId = get_current_blog_id();
		if ( empty( $keys ) ) {
			unset( $all[ $blogId ] );
		} else {
			$all[ $blogId ] = array_values( $keys );
		}
		if ( empty( $all ) ) {
			delete_user_meta( $userId, self::META_KEY );
			return;
		}
		update_user_meta( $userId, self::META_KEY, $all );
	}
}
