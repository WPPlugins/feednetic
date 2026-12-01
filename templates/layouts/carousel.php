<?php
/**
 * Carousel layout template.
 *
 * Variables: $posts, $mediaByPost, $settings, $locator, $feed
 *
 * @package Feednetic
 * @var array<int,array<string,mixed>>                  $posts
 * @var array<int,array<int,array<string,mixed>>>       $mediaByPost
 * @var array<string,mixed>                             $settings
 * @var \Feednetic\Render\TemplateLocator               $locator
 * @var array<string,mixed>                             $feed
 */

defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- template variables defined by TemplateLocator

$feedId  = (int) $feed['id'];
$trackId = 'feednetic-track-' . $feedId;
?>
<div class="feednetic-carousel" role="region" aria-label="<?php esc_attr_e( 'Post carousel', 'feednetic' ); ?>">
	<button
		class="feednetic-carousel__btn feednetic-carousel__btn--prev"
		type="button"
		aria-label="<?php esc_attr_e( 'Previous', 'feednetic' ); ?>"
		aria-controls="<?php echo esc_attr( $trackId ); ?>"
		disabled
	>&#8249;</button>
	<?php // Focusable so ← / → / Home / End scroll it (assets/src/frontend/carousel.ts). ?>
	<div class="feednetic-carousel__track" id="<?php echo esc_attr( $trackId ); ?>" tabindex="0" aria-label="<?php esc_attr_e( 'Posts, use the arrow keys to scroll', 'feednetic' ); ?>">
		<?php foreach ( $posts as $postRow ) : ?>
			<?php
			// Trusted: post.php's own output, built from escaped parts.
			// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
			echo $locator->render(
				'post.php',
				[
					'post'     => $postRow,
					'media'    => $mediaByPost[ (int) $postRow['id'] ] ?? [],
					'settings' => $settings,
				]
			);
			// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
			?>
		<?php endforeach; ?>
	</div>
	<button
		class="feednetic-carousel__btn feednetic-carousel__btn--next"
		type="button"
		aria-label="<?php esc_attr_e( 'Next', 'feednetic' ); ?>"
		aria-controls="<?php echo esc_attr( $trackId ); ?>"
	>&#8250;</button>
</div>
