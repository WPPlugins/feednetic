<?php
/**
 * REST controller: onboarding.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Rest;

defined( 'ABSPATH' ) || exit;

/**
 * POST /onboarding/dismiss — marks the first-run guide as dismissed.
 * POST /onboarding/ack-complete — records that the one-time "You're all set" state was shown.
 *
 * Admin-only.
 */
final class OnboardingController {

	private const NAMESPACE = 'feednetic/v1';

	public function register(): void {
		add_action( 'rest_api_init', [ $this, 'registerRoutes' ] );
	}

	public function registerRoutes(): void {
		register_rest_route(
			self::NAMESPACE,
			'/onboarding/dismiss',
			[
				'methods'             => 'POST',
				'callback'            => [ $this, 'dismiss' ],
				'permission_callback' => [ Permissions::class, 'adminOnly' ],
			]
		);

		register_rest_route(
			self::NAMESPACE,
			'/onboarding/ack-complete',
			[
				'methods'             => 'POST',
				'callback'            => [ $this, 'ackComplete' ],
				'permission_callback' => [ Permissions::class, 'adminOnly' ],
			]
		);
	}

	/**
	 * POST /onboarding/dismiss
	 *
	 * @param  \WP_REST_Request $request Incoming REST request.
	 * @return \WP_REST_Response
	 */
	public function dismiss( \WP_REST_Request $request ): \WP_REST_Response { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found
		update_option( DashboardController::OPTION_DISMISSED, '1', false );
		return new \WP_REST_Response( [ 'dismissed' => true ], 200 );
	}

	/**
	 * POST /onboarding/ack-complete
	 *
	 * @param  \WP_REST_Request $request Incoming REST request.
	 * @return \WP_REST_Response
	 */
	public function ackComplete( \WP_REST_Request $request ): \WP_REST_Response { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found
		update_option( DashboardController::OPTION_CELEBRATED, '1', false );
		return new \WP_REST_Response( [ 'acknowledged' => true ], 200 );
	}
}
