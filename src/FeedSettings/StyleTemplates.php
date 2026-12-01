<?php
/**
 * Style tab templates (visual values only) known on the server.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\FeedSettings;

defined( 'ABSPATH' ) || exit;

/**
 * A template sets only visual values (gap, radius, overlay look, colours);
 * it never sets layout, columns or anything else. The free plugin ships
 * Classic; add-ons add more through the `feednetic/style_templates` filter.
 *
 * A feed whose stored `style_template` is not a known template (a removed
 * one, or an add-on's while the add-on is inactive) is shown with Classic's
 * style values; its stored layout and other settings are untouched.
 */
final class StyleTemplates {

	public const DEFAULT_ID = 'classic-grid';

	/** @var array<string,array<string,mixed>> */
	private const BUILT_IN = [
		self::DEFAULT_ID => [
			'style_gap'    => 4,
			'style_radius' => 0,
		],
	];

	/**
	 * Every known template: id => visual values.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function all(): array {
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$templates = apply_filters( 'feednetic/style_templates', self::BUILT_IN );
		$templates = is_array( $templates ) ? $templates : [];
		return array_merge( self::BUILT_IN, array_filter( $templates, 'is_array' ) );
	}

	/**
	 * Settings with Classic's style values when `style_template` is unknown.
	 *
	 * @param array<string,mixed>                    $settings  Feed settings.
	 * @param array<string,array<string,mixed>>|null $templates Known templates (default: all()).
	 * @return array<string,mixed>
	 */
	public static function resolve( array $settings, ?array $templates = null ): array {
		$id = isset( $settings['style_template'] ) ? (string) $settings['style_template'] : '';
		if ( '' === $id ) {
			return $settings;
		}
		$templates = null === $templates ? self::all() : $templates;
		if ( isset( $templates[ $id ] ) ) {
			return $settings;
		}
		$classic                    = $templates[ self::DEFAULT_ID ] ?? self::BUILT_IN[ self::DEFAULT_ID ];
		$settings                   = array_merge( $settings, $classic );
		$settings['style_template'] = self::DEFAULT_ID;
		return $settings;
	}
}
