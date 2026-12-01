<?php
/**
 * Empty feed state template.
 *
 * @package Feednetic
 * @var array<string,mixed> $feed
 * @var array<string,mixed> $settings
 * @var bool                $processing  Optional. True when posts exist but media is still downloading.
 */

defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- template variables defined by TemplateLocator

if ( ! current_user_can( 'manage_options' ) ) {
	return;
}

$processing = ! empty( $processing );
?>
<div class="feednetic-empty-state">
	<?php if ( $processing ) : ?>
		<p><?php esc_html_e( 'Media is being downloaded — your posts will appear shortly.', 'feednetic' ); ?></p>
	<?php else : ?>
		<p><?php esc_html_e( 'This feed has no posts yet. Posts will appear after the first background fetch.', 'feednetic' ); ?></p>
	<?php endif; ?>
</div>
