<?php
/**
 * WordPress-backed logger.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Logger;

defined( 'ABSPATH' ) || exit;

use Feednetic\Core\Contract\LoggerInterface;

/**
 * Writes log entries to debug.log only — never to the screen.
 *
 * Entries go through error_log(), and only when WP_DEBUG and WP_DEBUG_LOG
 * are both on: WordPress then points PHP's error log at debug.log (or the
 * WP_DEBUG_LOG path), so nothing is printed whatever WP_DEBUG_DISPLAY says.
 * A log line can therefore never break a redirect (OAuth callback,
 * admin-post) or a JSON response (REST, AJAX, cron). (wp_trigger_error()
 * was used before; it also displays the message when WP_DEBUG_DISPLAY is on,
 * which sent output before the OAuth callback's redirect.)
 *
 * Quiet by default, so a site's debug.log only shows real problems:
 *  - errors and warnings: when WP_DEBUG_LOG is on;
 *  - info and debug: also only when FEEDNETIC_DEBUG is defined and true.
 * Operational problems are also shown in the admin (source status / last error).
 */
final class WpLogger implements LoggerInterface {

	/** @var string */
	private $channel;

	/** @var bool */
	private $problems;

	/** @var bool */
	private $verbose;

	/** @var callable(string,512|1024):void */
	private $emit;

	/**
	 * @param string    $channel  Prefix of every entry.
	 * @param bool|null $problems Log errors/warnings (default: WP_DEBUG and WP_DEBUG_LOG on).
	 * @param bool|null $verbose  Log info/debug (default: the same, plus FEEDNETIC_DEBUG).
	 * @param (callable(string,512|1024):void)|null $emit Receives (message, E_USER_WARNING|E_USER_NOTICE); tests pass a spy.
	 */
	public function __construct( string $channel = 'feednetic', ?bool $problems = null, ?bool $verbose = null, ?callable $emit = null ) {
		$toDebugLog     = self::debugLogOn();
		$this->channel  = $channel;
		$this->problems = null !== $problems ? $problems : $toDebugLog;
		$this->verbose  = null !== $verbose ? $verbose : ( $toDebugLog && defined( 'FEEDNETIC_DEBUG' ) && FEEDNETIC_DEBUG );
		$this->emit     = $emit ?? static function ( string $message ): void {
			// debug.log only (see the class comment): error_log() never prints to the page.
			error_log( $message ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- written only when WP_DEBUG and WP_DEBUG_LOG are on, i.e. to debug.log.
		};
	}

	/** Whether WordPress sends PHP's error log to debug.log (WP_DEBUG and WP_DEBUG_LOG on). */
	public static function debugLogOn(): bool {
		return defined( 'WP_DEBUG' ) && WP_DEBUG && defined( 'WP_DEBUG_LOG' ) && WP_DEBUG_LOG;
	}

	/** @param array<string,mixed> $context */
	public function error( string $message, array $context = [] ): void {
		if ( $this->problems ) {
			$this->write( 'ERROR', $message, $context );
		}
	}

	/** @param array<string,mixed> $context */
	public function warning( string $message, array $context = [] ): void {
		if ( $this->problems ) {
			$this->write( 'WARNING', $message, $context );
		}
	}

	/** @param array<string,mixed> $context */
	public function info( string $message, array $context = [] ): void {
		if ( $this->verbose ) {
			$this->write( 'INFO', $message, $context );
		}
	}

	/** @param array<string,mixed> $context */
	public function debug( string $message, array $context = [] ): void {
		if ( $this->verbose ) {
			$this->write( 'DEBUG', $message, $context );
		}
	}

	/**
	 * @param array<string,mixed> $context
	 */
	private function write( string $level, string $message, array $context ): void {
		$entry = sprintf( '[%s][%s] %s', $this->channel, $level, $message );
		if ( ! empty( $context ) ) {
			$encoded = wp_json_encode( $context );
			$entry  .= ' ' . ( false !== $encoded ? $encoded : '{}' );
		}
		// Never E_USER_ERROR: that would stop the request.
		( $this->emit )( $entry, in_array( $level, [ 'ERROR', 'WARNING' ], true ) ? E_USER_WARNING : E_USER_NOTICE );
	}
}
