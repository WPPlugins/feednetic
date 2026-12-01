<?php
/**
 * Compact number formatting for templates.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Render;

defined( 'ABSPATH' ) || exit;

/**
 * One formatter for follower, post, like and comment counts, so every
 * template shows the same style no matter which one loads first.
 */
final class NumberFormat {

	/**
	 * 980 → "980", 12400 → "12.4K", 8000 → "8K", 1240000 → "1.2M".
	 * Rounds to one decimal; a value that would read "1000K" becomes "1M".
	 */
	public static function compact( int $n ): string {
		if ( $n >= 999950 ) {
			return self::trim( $n / 1000000 ) . 'M';
		}
		if ( $n >= 1000 ) {
			return self::trim( $n / 1000 ) . 'K';
		}
		return (string) $n;
	}

	private static function trim( float $value ): string {
		return rtrim( rtrim( number_format( $value, 1, '.', '' ), '0' ), '.' );
	}
}
