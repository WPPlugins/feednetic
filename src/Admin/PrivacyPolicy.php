<?php
/**
 * Suggested privacy policy text (Settings → Privacy → Policy guide).
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Admin;

defined( 'ABSPATH' ) || exit;

use Feednetic\Links;

/**
 * Adds Feednetic's suggested text to WordPress's privacy policy guide.
 */
final class PrivacyPolicy {

	public function register(): void {
		add_action( 'admin_init', [ $this, 'addSuggestedText' ] );
	}

	public function addSuggestedText(): void {
		if ( ! function_exists( 'wp_add_privacy_policy_content' ) ) {
			return;
		}
		wp_add_privacy_policy_content( 'Feednetic', wp_kses_post( wpautop( self::content(), false ) ) );
	}

	/**
	 * The suggested text (HTML).
	 */
	public static function content(): string {
		$tutorial = static function ( string $text ): string {
			return '<strong class="privacy-policy-tutorial">' . esc_html__( 'Suggested text:', 'feednetic' ) . ' </strong>' . $text;
		};

		$parts   = [];
		$parts[] = '<p class="privacy-policy-tutorial">' . esc_html__(
			'Feednetic shows posts from your own Instagram account or Facebook Page. It stores those posts, their images and the access token on your site; it does not collect data about visitors, set cookies or track them. Adapt the text below to how you use it.',
			'feednetic'
		) . '</p>';

		$parts[] = '<h2>' . esc_html__( 'Embedded social media posts', 'feednetic' ) . '</h2>';
		$parts[] = '<p>' . $tutorial(
			esc_html__(
				'Our website shows posts from our Instagram and/or Facebook accounts. The posts and their images are stored on and delivered from our own website, so viewing them does not send your data to Instagram or Facebook.',
				'feednetic'
			)
		) . '</p>';
		$parts[] = '<p>' . esc_html__(
			'When you click a video, a "View on Instagram" or "View on Facebook" link or a Follow button, you are taken to, or a player is loaded from, Instagram or Facebook (Meta Platforms). Meta may then collect data such as your IP address, browser information and, if you are logged in, link the visit to your account.',
			'feednetic'
		) . ' ' . sprintf(
			/* translators: %s: link to Meta's privacy policy. */
			esc_html__( 'See %s.', 'feednetic' ),
			'<a href="' . esc_url( Links::META_PRIVACY ) . '">' . esc_html__( "Meta's Privacy Policy", 'feednetic' ) . '</a>'
		) . '</p>';

		$parts[] = '<h2>' . esc_html__( 'Connecting accounts (site administrators)', 'feednetic' ) . '</h2>';
		$parts[] = '<p>' . $tutorial(
			esc_html__(
				'To connect our Instagram account or Facebook Page, the Feednetic Connect service (feednetic.io) receives our website address and a one-time login code while an administrator connects. It does not store our posts or access tokens. Access tokens are stored encrypted in our website database.',
				'feednetic'
			)
		) . ' ' . sprintf(
			/* translators: 1: privacy policy link, 2: terms link. */
			esc_html__( 'See the Feednetic %1$s and %2$s.', 'feednetic' ),
			'<a href="' . esc_url( Links::PRIVACY ) . '">' . esc_html__( 'privacy policy', 'feednetic' ) . '</a>',
			'<a href="' . esc_url( Links::TERMS ) . '">' . esc_html__( 'terms', 'feednetic' ) . '</a>'
		) . '</p>';

		return implode( "\n", $parts );
	}
}
