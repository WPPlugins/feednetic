<?php
/**
 * REST permission helpers.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Rest;

defined( 'ABSPATH' ) || exit;

/**
 * Centralises the permission check used by all admin-only REST routes.
 */
final class Permissions {

	/**
	 * Permission callback that allows only logged-in users with manage_options.
	 *
	 * Returns a WP_Error with HTTP 401 if the request is unauthenticated,
	 * a WP_Error with HTTP 403 if the user lacks manage_options, and true
	 * on success.
	 *
	 * @return true|\WP_Error
	 */
	public static function adminOnly() {
		if ( ! is_user_logged_in() ) {
			return new \WP_Error(
				'feednetic/unauthorized',
				__( 'You must be logged in to access this endpoint.', 'feednetic' ),
				[ 'status' => 401 ]
			);
		}

		if ( ! current_user_can( 'manage_options' ) ) {
			return new \WP_Error(
				'feednetic/forbidden',
				__( 'You do not have permission to access this endpoint.', 'feednetic' ),
				[ 'status' => 403 ]
			);
		}

		return true;
	}
}
