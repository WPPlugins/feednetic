<?php
/**
 * wp_kses() allowed-tags lists for HTML that filters return.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Render;

defined( 'ABSPATH' ) || exit;

/**
 * The feed's own markup is built from escaped template parts. HTML that an
 * add-on returns through a filter (feednetic/render/header_html,
 * feednetic/render/follow_html, feednetic/render/after_feed_html) is escaped
 * with wp_kses() and one of these lists before it is output. Each list covers
 * the markup Feednetic and Feednetic Pro actually render there, and nothing
 * else: no scripts, no inline event handlers, no forms or iframes.
 */
final class AllowedHtml {

	/**
	 * The Follow row: a wrapper, links, labels and the network icon.
	 *
	 * @return array<string,array<string,bool>>
	 */
	public static function follow(): array {
		return array_merge(
			[
				'div'  => self::attrs(),
				'a'    => self::attrs( [ 'href', 'target', 'rel' ] ),
				'span' => self::attrs(),
			],
			self::svg()
		);
	}

	/**
	 * The feed header: avatar, name, handle, stats, bio and Follow links
	 * (one account, or Pro's row of accounts).
	 *
	 * @return array<string,array<string,bool>>
	 */
	public static function header(): array {
		return array_merge(
			self::follow(),
			[
				'p'      => self::attrs(),
				'strong' => self::attrs(),
				'img'    => self::attrs( [ 'src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading', 'decoding' ] ),
			]
		);
	}

	/**
	 * A whole feed: header, layouts (grid, carousel, Pro's masonry), post
	 * tiles, overlays, Load more, and Pro's loading placeholder.
	 *
	 * @return array<string,array<string,bool>>
	 */
	public static function feed(): array {
		return array_merge(
			self::header(),
			[
				'article' => self::attrs(),
				'picture' => self::attrs(),
				'source'  => self::attrs( [ 'type', 'srcset', 'sizes', 'media', 'width', 'height' ] ),
				'button'  => self::attrs( [ 'type', 'disabled' ] ),
				'ul'      => self::attrs(),
				'li'      => self::attrs(),
				'em'      => self::attrs(),
				'br'      => [],
			]
		);
	}

	/**
	 * Inline SVG icons and network badges.
	 *
	 * @return array<string,array<string,bool>>
	 */
	public static function svg(): array {
		$paint = [ 'fill', 'fill-rule', 'clip-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'transform' ];
		return [
			'svg'            => self::attrs( [ 'xmlns', 'viewbox', 'width', 'height', 'focusable', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin' ] ),
			'g'              => self::attrs( $paint ),
			'path'           => self::attrs( array_merge( [ 'd' ], $paint ) ),
			'circle'         => self::attrs( array_merge( [ 'cx', 'cy', 'r' ], $paint ) ),
			'rect'           => self::attrs( array_merge( [ 'x', 'y', 'width', 'height', 'rx', 'ry' ], $paint ) ),
			'line'           => self::attrs( array_merge( [ 'x1', 'y1', 'x2', 'y2' ], $paint ) ),
			'polyline'       => self::attrs( array_merge( [ 'points' ], $paint ) ),
			'polygon'        => self::attrs( array_merge( [ 'points' ], $paint ) ),
			'defs'           => [],
			'lineargradient' => self::attrs( [ 'x1', 'y1', 'x2', 'y2', 'gradientunits', 'gradienttransform' ] ),
			'radialgradient' => self::attrs( [ 'cx', 'cy', 'r', 'fx', 'fy', 'gradientunits', 'gradienttransform' ] ),
			'stop'           => self::attrs( [ 'offset', 'stop-color', 'stop-opacity' ] ),
			'title'          => [],
		];
	}

	/**
	 * Common attributes (class, id, style, title, role, tabindex, hidden,
	 * aria-*, data-*) plus $extra.
	 *
	 * @param  string[] $extra
	 * @return array<string,bool>
	 */
	private static function attrs( array $extra = [] ): array {
		$names = array_merge(
			[
				'class',
				'id',
				'style',
				'title',
				'role',
				'tabindex',
				'hidden',
				'aria-hidden',
				'aria-label',
				'aria-labelledby',
				'aria-describedby',
				'aria-controls',
				'aria-expanded',
				'aria-current',
				'aria-busy',
				'aria-live',
				'data-*',
			],
			$extra
		);
		return array_fill_keys( $names, true );
	}
}
