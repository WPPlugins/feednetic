<?php
/**
 * Strips sensitive values from exception messages.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic;

defined( 'ABSPATH' ) || exit;

/**
 * Redacts token-like query parameters, Bearer tokens, and HTML from a message
 * before it is stored in the database (last_error) or returned to the browser.
 */
final class ErrorSanitizer {

	/**
	 * Returns a sanitized copy of an exception message.
	 *
	 * - Redacts access_token, token, client_secret, and client_id
	 *   values from URL query strings.
	 * - Redacts OAuth Bearer token strings.
	 * - Strips HTML tags.
	 * - Truncates to 500 characters so the column is never overrun.
	 *
	 * @param string $message Raw exception message.
	 * @return string Safe, truncated message.
	 */
	public static function sanitize( string $message ): string {
		// Redact sensitive query-string parameters.
		$message = (string) preg_replace(
			'/([?&](?:access_token|token|client_secret|client_id)=)[^\s&]*/i',
			'$1[redacted]',
			$message
		);

		// Redact Bearer token literals.
		$message = (string) preg_replace(
			'/\bBearer\s+[A-Za-z0-9\-_.~+\/]+=*/i',
			'Bearer [redacted]',
			$message
		);

		$message = wp_strip_all_tags( $message );

		return (string) substr( $message, 0, 500 );
	}
}
