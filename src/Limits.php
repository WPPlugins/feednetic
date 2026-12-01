<?php
/**
 * Technical limits of the free plugin.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic;

defined( 'ABSPATH' ) || exit;

/**
 * The free plugin has no plan limits (WordPress.org Guideline 5) and never
 * checks a license:
 *
 *  - Accounts: any number of Instagram accounts and Facebook Pages.
 *  - A feed shows one account by design (no count to raise; combining
 *    accounts in one feed is code that lives in Feednetic Pro).
 *  - Sync interval: every interval the scheduler supports is available to
 *    everyone; the only floor is the technical MIN_FETCH_INTERVAL, which is
 *    not filterable.
 */
final class Limits {

	/** Where the "Available in Feednetic Pro" note links to (kept for add-ons). */
	public const PRO_URL = Links::PRO;

	/**
	 * Technical floor for the sync interval (seconds), the same for everyone:
	 * nothing schedules fetches more often, so the network APIs are not hammered.
	 */
	public const MIN_FETCH_INTERVAL = 300;

	/**
	 * Shortest allowed sync interval in seconds (MIN_FETCH_INTERVAL; not a plan
	 * limit, so not filterable).
	 */
	public static function minFetchInterval(): int {
		return self::MIN_FETCH_INTERVAL;
	}

	/**
	 * The fetch interval to schedule: the stored setting, never below the floor.
	 */
	public static function effectiveFetchInterval(): int {
		$stored   = get_option( 'feednetic_settings', '' );
		$decoded  = is_string( $stored ) && '' !== $stored ? json_decode( $stored, true ) : [];
		$interval = is_array( $decoded ) && isset( $decoded['fetch_interval'] ) ? (int) $decoded['fetch_interval'] : 3600;
		return max( self::minFetchInterval(), $interval );
	}

	/**
	 * Limits passed to the admin app (window.feednetic_admin.limits).
	 *
	 * @return array<string,int|string>
	 */
	public static function forScript(): array {
		return [
			'proUrl' => self::PRO_URL,
		];
	}
}
