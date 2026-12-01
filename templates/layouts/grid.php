<?php
/**
 * Grid layout template.
 *
 * Variables: $posts, $mediaByPost, $settings, $locator, $feed
 *
 * @package Feednetic
 * @var array<int,array<string,mixed>>                  $posts
 * @var array<int,array<int,array<string,mixed>>>       $mediaByPost
 * @var array<string,mixed>                             $settings
 * @var \Feednetic\Render\TemplateLocator               $locator
 */

defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- template variables defined by TemplateLocator
?>
<div class="feednetic-grid">
	<?php foreach ( $posts as $feednetic_post_row ) : ?>
		<?php
		// Trusted: post.php's own output, built from escaped parts.
		// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
		echo $locator->render(
			'post.php',
			[
				'post'     => $feednetic_post_row,
				'media'    => $mediaByPost[ (int) $feednetic_post_row['id'] ] ?? [],
				'settings' => $settings,
			]
		);
		// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
		?>
	<?php endforeach; ?>
</div>
