<?php
/**
 * Every external URL the plugin shows or calls by name, in one place.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic;

defined( 'ABSPATH' ) || exit;

/**
 * External links. The admin app receives them as window.feednetic_admin.links
 * (see forScript()); PHP code references the constants. Plugin header URIs in
 * feednetic.php cannot use constants and are listed in docs/reports/links-audit.
 * Network API base URLs live in packages/core next to each adapter.
 */
final class Links {

	/** Feednetic site. */
	public const SITE = 'https://feednetic.io';

	/** "Available in Feednetic Pro" notes, the Settings Pro card, REST limit errors. */
	public const PRO = 'https://feednetic.io/pricing';

	/** General documentation (Dashboard "How to add the block"). */
	public const DOCS = 'https://feednetic.io/docs';

	/**
	 * Setup guide: Dashboard "View the setup guide", Connect dialog "Learn how"
	 * (switching to a professional Instagram account) and "No Pages found".
	 */
	public const SETUP_GUIDE = 'https://feednetic.io/docs/setup-guide';

	/** Privacy policy of the connection service (privacy policy text, readme). */
	public const PRIVACY = 'https://feednetic.io/privacy';

	/** Terms of the connection service (privacy policy text, readme). */
	public const TERMS = 'https://feednetic.io/terms';

	/** Connection service (OAuth relay); FEEDNETIC_RELAY_URL overrides it. */
	public const RELAY = 'https://feednetic.io/oauth';

	/** Public profile base for the header Follow link when no profile URL is stored yet. */
	public const INSTAGRAM_PROFILE = 'https://www.instagram.com/';

	/** Public profile base for the header Follow link when no profile URL is stored yet. */
	public const FACEBOOK_PROFILE = 'https://www.facebook.com/';

	/** Meta Privacy Policy (privacy policy text). */
	public const META_PRIVACY = 'https://www.facebook.com/privacy/policy/';

	/**
	 * Links passed to the admin app (window.feednetic_admin.links).
	 *
	 * @return array<string,string>
	 */
	public static function forScript(): array {
		return [
			'pro'        => self::PRO,
			'docs'       => self::DOCS,
			'setupGuide' => self::SETUP_GUIDE,
			'privacy'    => self::PRIVACY,
			'terms'      => self::TERMS,
		];
	}
}
