<?php
/**
 * Shared settings validator for feed settings.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\FeedSettings;

defined( 'ABSPATH' ) || exit;

/**
 * Validates and sanitises a feed settings array against the registered schema.
 *
 * Used by FeedsController (REST), FeedRenderer (overrides/preview), shortcode
 * attributes, and block attributes so every entry point applies the same rules.
 *
 * Unknown keys are dropped. Values are cast by type; strings are plain text
 * (sanitize_text_field). Integers are clamped to [minimum, maximum]. Enum
 * violations revert to the schema default.
 */
final class SettingsValidator {

	/**
	 * Validates $settings against the feednetic/feed_settings_schema filter.
	 *
	 * Only keys declared in the schema are kept; all other keys are stripped.
	 *
	 * @param  array<string,mixed> $settings Raw settings to validate.
	 * @return array<string,mixed> Validated settings (subset of $settings).
	 */
	public static function validate( array $settings ): array {
		/** @var array<string,array<string,mixed>> $schema */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$schema = apply_filters( 'feednetic/feed_settings_schema', array() );

		$validated = array();

		foreach ( $schema as $key => $definition ) {
			if ( ! array_key_exists( $key, $settings ) ) {
				continue;
			}

			$value    = $settings[ $key ];
			$nullable = ! empty( $definition['nullable'] );

			// Pass null through for nullable fields without casting.
			if ( $nullable && null === $value ) {
				$validated[ $key ] = null;
				continue;
			}

			$type = isset( $definition['type'] ) ? (string) $definition['type'] : 'string';

			// Cast to declared type.
			if ( 'integer' === $type ) {
				$value = (int) $value;
				if ( isset( $definition['minimum'] ) && $value < (int) $definition['minimum'] ) {
					$value = (int) $definition['minimum'];
				}
				if ( isset( $definition['maximum'] ) && $value > (int) $definition['maximum'] ) {
					$value = (int) $definition['maximum'];
				}
			} elseif ( 'boolean' === $type ) {
				$value = (bool) $value;
			} elseif ( 'array' === $type ) {
				if ( ! is_array( $value ) ) {
					$value = [];
				}
				// Sanitize each element as a string.
				$value = array_values(
					array_filter(
						array_map( 'sanitize_text_field', $value ),
						static function ( $item ) {
							return '' !== $item;
						}
					)
				);
			} else {
				// Plain text only: no setting carries markup, CSS or script.
				$value = sanitize_text_field( is_scalar( $value ) ? (string) $value : '' );
			}

			// Revert to default when enum value is invalid.
			if ( isset( $definition['enum'] ) && is_array( $definition['enum'] ) ) {
				if ( ! in_array( $value, $definition['enum'], true ) ) {
					$value = isset( $definition['default'] ) ? $definition['default'] : $value;
				}
			}

			$validated[ $key ] = $value;
		}

		return $validated;
	}
}
