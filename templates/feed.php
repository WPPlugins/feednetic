<?php
/**
 * Feed outer wrapper template.
 *
 * @package Feednetic
 * @var array<string,mixed>                             $feed
 * @var array<string,mixed>                             $settings
 * @var array<int,array<string,mixed>>                  $posts
 * @var array<int,array<int,array<string,mixed>>>       $mediaByPost
 * @var \Feednetic\Render\TemplateLocator               $locator
 * @var string                                          $layoutTemplate
 * @var array<string,mixed>|null                        $source
 */

defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- template variables defined by TemplateLocator

// These helpers are defined in header.php; duplicate guards cover renders that skip the header.
if ( ! function_exists( 'feednetic_network_icon_svg' ) ) {
	/**
	 * Returns a tiny inline SVG for the given network slug.
	 */
	function feednetic_network_icon_svg( string $network ): string {
		$network = strtolower( $network );
		if ( false !== strpos( $network, 'instagram' ) ) {
			return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" fill="currentColor"/></svg>';
		}
		if ( false !== strpos( $network, 'facebook' ) ) {
			return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" fill="currentColor"/></svg>';
		}
		return '';
	}
}

if ( ! function_exists( 'feednetic_svg_allowed_html' ) ) {
	/**
	 * Returns the wp_kses allowed-tags array for the inline network icon SVGs.
	 *
	 * @return array<string,array<string,bool>>
	 */
	function feednetic_svg_allowed_html(): array {
		return [
			'svg'  => [
				'xmlns'       => true,
				'viewbox'     => true,
				'width'       => true,
				'height'      => true,
				'aria-hidden' => true,
				'focusable'   => true,
			],
			'path' => [
				'd'    => true,
				'fill' => true,
			],
		];
	}
}

$layout         = sanitize_key( (string) ( $settings['layout'] ?? 'grid' ) );
$columnsDesktop = (int) ( $settings['columns_desktop'] ?? 3 );
$columnsTablet  = (int) ( $settings['columns_tablet'] ?? 2 );
$columnsMobile  = (int) ( $settings['columns_mobile'] ?? 1 );
$styleGap       = max( 0, (int) ( $settings['style_gap'] ?? 8 ) );
$styleRadius    = max( 0, (int) ( $settings['style_radius'] ?? 6 ) );
$headerEnabled  = ! empty( $settings['header_enabled'] );
$buttonsFollow  = ! empty( $settings['buttons_follow'] );
$loadMore       = isset( $settings['buttons_load_more'] )
	? ! empty( $settings['buttons_load_more'] )
	: ! empty( $settings['load_more'] );
$feedIdAttr     = (string) $feed['id'];

$source = isset( $source ) && is_array( $source ) ? $source : null;

$inlineStyle = implode(
	';',
	[
		'--feednetic-gap:' . $styleGap . 'px',
		'--feednetic-radius:' . $styleRadius . 'px',
		'--feednetic-columns-desktop:' . $columnsDesktop,
		'--feednetic-columns-tablet:' . $columnsTablet,
		'--feednetic-columns-mobile:' . $columnsMobile,
	]
);

$wrapperAttrs = [
	'class'        => 'feednetic-feed feednetic-layout-' . sanitize_html_class( (string) $layout ) . ' feednetic-feed-' . $feedIdAttr,
	'id'           => 'feednetic-feed-' . $feedIdAttr,
	'data-feed-id' => $feedIdAttr,
	'style'        => $inlineStyle,
];
// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
$wrapperAttrs = (array) apply_filters( 'feednetic/render/feed_wrapper_attrs', $wrapperAttrs, $feed, $settings );
?>
<div <?php echo \Feednetic\Render\HtmlAttributes::render( $wrapperAttrs ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by HtmlAttributes ?>>
	<?php
	if ( $headerEnabled ) {
		$headerHtml = null !== $source ? $locator->render( 'header.php', compact( 'source', 'settings' ) ) : '';
		/**
		 * Filters the feed header HTML (the account's header; '' when the feed
		 * has no account). Add-ons may return their own markup; it is escaped
		 * with wp_kses() and AllowedHtml::header() at output.
		 *
		 * @param string                   $headerHtml HTML.
		 * @param array<string,mixed>      $feed       Feed row (id 0 for an unsaved preview).
		 * @param array<string,mixed>      $settings   Feed settings.
		 * @param array<string,mixed>|null $source     The feed's account.
		 */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$headerHtml = (string) apply_filters( 'feednetic/render/header_html', $headerHtml, $feed, $settings, $source );
		echo wp_kses( $headerHtml, \Feednetic\Render\AllowedHtml::header() );
	}
	?>

	<?php
	// Trusted: the layout template's own output, built from escaped parts (a
	// filtered layout slug only picks which shipped/registered template runs).
	// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
	echo $locator->render(
		$layoutTemplate,
		compact( 'posts', 'mediaByPost', 'settings', 'locator', 'feed' )
	);
	// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
	?>

	<?php
	// The editor preview renders the row with the header too (it hides the
	// one that does not apply on the client).
	if ( $buttonsFollow && ( ! $headerEnabled || ! empty( $settings['_preview_all_parts'] ) ) ) {
		$followHtml = '';
		$profileUrl = null !== $source && ! empty( $source['profile_url'] ) ? (string) $source['profile_url'] : '';
		if ( '' !== $profileUrl ) {
			$srcName = (string) ( $source['name'] ?? '' );
			$iconSvg = feednetic_network_icon_svg( (string) ( $source['network'] ?? '' ) );
			ob_start();
			?>
	<div class="feednetic-follow-row">
		<a
			href="<?php echo esc_url( $profileUrl ); ?>"
			class="feednetic-follow-btn"
			target="_blank"
			rel="noopener noreferrer"
			<?php if ( '' !== $srcName ) : ?>
			aria-label="<?php echo esc_attr( sprintf( /* translators: %s: account name */ __( 'Follow %s', 'feednetic' ), $srcName ) ); ?>"
			<?php endif; ?>
		>
			<?php if ( '' !== $iconSvg ) : ?>
			<span aria-hidden="true"><?php echo wp_kses( $iconSvg, feednetic_svg_allowed_html() ); ?></span>
			<?php endif; ?>
			<?php if ( '' !== $srcName ) : ?>
				<?php echo esc_html( $srcName ); ?>
			<?php else : ?>
				<?php esc_html_e( 'Follow', 'feednetic' ); ?>
			<?php endif; ?>
		</a>
	</div>
			<?php
			$followHtml = (string) ob_get_clean();
		}
		/**
		 * Filters the Follow row shown under the posts when the header is off
		 * ('' when the account has no profile link). Add-ons may return their
		 * own markup; it is escaped with wp_kses() and AllowedHtml::follow() at output.
		 *
		 * @param string                   $followHtml HTML.
		 * @param array<string,mixed>      $feed       Feed row.
		 * @param array<string,mixed>      $settings   Feed settings.
		 * @param array<string,mixed>|null $source     The feed's account.
		 */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$followHtml = (string) apply_filters( 'feednetic/render/follow_html', $followHtml, $feed, $settings, $source );
		echo wp_kses( $followHtml, \Feednetic\Render\AllowedHtml::follow() );
	}
	?>

	<?php
	// Shown only when more posts exist; continues from exactly the rows shown
	// (theme overrides of this template may not receive the new variables).
	$hasMore    = isset( $hasMore ) ? (bool) $hasMore : true;
	$nextOffset = isset( $nextOffset ) ? (int) $nextOffset : count( $posts );
	$perPage    = isset( $perPage ) ? (int) $perPage : (int) ( $settings['count'] ?? 12 );
	?>
	<?php if ( $loadMore && $hasMore && 'carousel' !== $layout ) : ?>
	<div class="feednetic-load-more-wrapper">
		<button
			class="feednetic-load-more"
			data-feed-id="<?php echo esc_attr( $feedIdAttr ); ?>"
			data-offset="<?php echo esc_attr( (string) $nextOffset ); ?>"
			data-per-page="<?php echo esc_attr( (string) $perPage ); ?>"
			type="button"
		>
			<?php esc_html_e( 'Load more posts', 'feednetic' ); ?>
		</button>
	</div>
	<?php endif; ?>
</div>
