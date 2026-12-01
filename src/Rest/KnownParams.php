<?php
/**
 * REST helper: reject body params a route does not declare.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Rest;

defined( 'ABSPATH' ) || exit;

/**
 * WordPress ignores body params a route does not declare in its "args". The
 * feed write and preview routes answer them with 400 instead, so a client
 * never believes a field was saved when it was not (e.g. a "sources" list:
 * a feed has one account, "source_id"). An add-on that adds a param through
 * feednetic/rest/feed_args or feednetic/rest/preview_args declares it.
 */
final class KnownParams {

	/** Params WordPress itself may add to a request body. */
	private const RESERVED = [ '_locale', '_method', '_wpnonce', '_envelope', '_fields', '_embed', 'rest_route' ];

	/**
	 * @return \WP_Error|null 400 listing the unknown params, or null when all are known.
	 */
	public static function check( \WP_REST_Request $request ): ?\WP_Error {
		$attributes = $request->get_attributes();
		$declared   = array_keys( (array) ( $attributes['args'] ?? [] ) );
		$given      = array_keys( array_merge( (array) $request->get_body_params(), (array) $request->get_json_params() ) );
		$unknown    = array_values( array_diff( $given, $declared, self::RESERVED ) );

		if ( empty( $unknown ) ) {
			return null;
		}

		return new \WP_Error(
			'rest_invalid_param',
			/* translators: %s: comma-separated parameter names */
			sprintf( __( 'Unknown parameter(s): %s', 'feednetic' ), implode( ', ', array_map( 'sanitize_key', $unknown ) ) ),
			[
				'status'  => 400,
				'unknown' => $unknown,
			]
		);
	}
}
