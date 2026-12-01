<?php
/**
 * Admin page registration and asset enqueueing.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the Feednetic top-level admin menu page and enqueues the React
 * admin app (build/admin.js) only on that page.
 */
final class AdminPage {

	/**
	 * Registers WordPress hooks.
	 */
	public function register(): void {
		add_action( 'admin_menu', [ $this, 'addMenuPage' ] );
		add_action( 'admin_enqueue_scripts', [ $this, 'enqueueMenuIcon' ] );
		add_action( 'admin_enqueue_scripts', [ $this, 'enqueueAssets' ] );
		add_filter( 'admin_body_class', [ $this, 'addBodyClass' ] );
	}

	/**
	 * Menu position: below the core menus, right after Settings (80). Core
	 * uses no slot between 80 and the last separator (99).
	 */
	public const MENU_POSITION = 81;

	/**
	 * The Feednetic mark for the admin menu (assets/images/menu-icon.svg; source:
	 * docs/brand/feednetic-wp-menu-icon.svg), 20×20 like the core icons. Used as
	 * a CSS mask (see menuIconCss()), so only its shape matters.
	 */
	private const MENU_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 100 100"><path fill="black" d="M68 8 H43 A31 31 0 0 0 12 39 V86 A6 6 0 0 0 18 92 H28 A6 6 0 0 0 34 86 V70 H68 V48 H43 A9 9 0 0 1 43 30 H68 Z"/><rect x="71" y="8" width="17" height="22" rx="4" fill="black"/><rect x="71" y="48" width="17" height="22" rx="4" fill="black"/></svg>';

	/**
	 * Registers the top-level admin menu page. The slug and every view URL
	 * (admin.php?page=feednetic&view=…) stay the same.
	 */
	public function addMenuPage(): void {
		add_menu_page(
			__( 'Feednetic', 'feednetic' ),
			__( 'Feednetic', 'feednetic' ),
			'manage_options',
			'feednetic',
			[ $this, 'renderPage' ],
			// No image: the icon is drawn by menuIconCss(). A data-URI SVG icon
			// is recoloured by svg-painter.js only after load (a black flash).
			'none',
			self::MENU_POSITION
		);
	}

	/**
	 * The menu icon as a data URI (for the CSS mask).
	 */
	public static function menuIcon(): string {
		return 'data:image/svg+xml;base64,' . base64_encode( self::MENU_ICON_SVG ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- data URI for the menu icon mask
	}

	/**
	 * CSS that draws the menu icon: the mark as a mask over the menu text
	 * colour (currentColor of the core ::before), so it has the right colour
	 * from the first paint and follows hover, the current page and every admin
	 * colour scheme — no script involved.
	 */
	public static function menuIconCss(): string {
		$mask = 'url("' . self::menuIcon() . '") center / 20px 20px no-repeat';
		return '#adminmenu .toplevel_page_feednetic .wp-menu-image::before{'
			. 'content:"";background-color:currentColor;'
			. '-webkit-mask:' . $mask . ';mask:' . $mask . ';}';
	}

	/**
	 * Prints the menu icon CSS on every admin page, in <head> (a registered
	 * handle without a file, carrying only the inline style).
	 */
	public function enqueueMenuIcon(): void {
		wp_register_style( 'feednetic-admin-menu', false, [], FEEDNETIC_VERSION );
		wp_enqueue_style( 'feednetic-admin-menu' );
		wp_add_inline_style( 'feednetic-admin-menu', self::menuIconCss() );
	}

	/**
	 * Renders the React app mount point.
	 */
	public function renderPage(): void {
		echo '<div id="feednetic-root"></div>';
	}

	/**
	 * Returns true when the current request is a Feednetic admin page.
	 */
	private function isOurPage(): bool {
		if ( ! is_admin() || ! function_exists( 'get_current_screen' ) ) {
			return false;
		}
		$screen = get_current_screen();
		return null !== $screen && 'toplevel_page_feednetic' === $screen->id;
	}

	/**
	 * Adds a body class on our admin page so CSS can scope rules to our pages.
	 *
	 * @param mixed $classes Space-separated body class string (raw filter value).
	 * @return string
	 */
	public function addBodyClass( $classes ): string {
		$classes = is_string( $classes ) ? $classes : '';
		if ( $this->isOurPage() ) {
			$classes .= ' feednetic-admin-page';
		}
		return $classes;
	}

	/**
	 * Enqueues JS and CSS only on the Feednetic admin page.
	 *
	 * @param mixed $hook Current admin page hook (raw action argument).
	 */
	public function enqueueAssets( $hook = '' ): void {
		if ( 'toplevel_page_feednetic' !== $hook ) {
			return;
		}

		$assetFile = FEEDNETIC_DIR . 'build/admin.asset.php';
		$asset     = is_readable( $assetFile )
			? (array) require $assetFile
			: [
				'dependencies' => [],
				'version'      => FEEDNETIC_VERSION,
			];

		/** @var string[] $dependencies */
		$dependencies = is_array( $asset['dependencies'] ) ? $asset['dependencies'] : [];
		$version      = is_string( $asset['version'] ) ? $asset['version'] : FEEDNETIC_VERSION;

		// Extension registry (window.wpFeednetic). Printed in <head> so add-on admin
		// scripts that depend on 'feednetic-registry' can register panels before the
		// admin app (footer) mounts.
		wp_enqueue_script( 'feednetic-registry', FEEDNETIC_URL . 'assets/js/registry.js', [], \Feednetic\AssetVersion::of( 'assets/js/registry.js' ), false );

		// Main admin script.
		wp_enqueue_script(
			'feednetic-admin',
			FEEDNETIC_URL . 'build/admin.js',
			array_merge( $dependencies, [ 'feednetic-registry' ] ),
			$version,
			true
		);

		// Admin styles — @wordpress/scripts outputs CSS as style-{entry}.css.
		if ( file_exists( FEEDNETIC_DIR . 'build/style-admin.css' ) ) {
			wp_enqueue_style(
				'feednetic-admin',
				FEEDNETIC_URL . 'build/style-admin.css',
				[],
				\Feednetic\AssetVersion::of( 'build/style-admin.css' )
			);
		}

		// Hide WP admin notices and footer on our pages.
		// Uses :has() scoped to #feednetic-root so it only activates when our app
		// is mounted; other plugins' notices remain visible on the rest of wp-admin.
		// Important plugin messages (expired tokens, sync errors) are surfaced
		// inside the Dashboard "Needs attention" card, not as WP admin notices.
		// Admin shell: full-width content area, no Screen Options / Help panel.
		// #wpcontent's 20px (10px at ≤782px) padding on the menu side is removed
		// so the tab bar and editor panels touch the admin menu (RTL: right).
		wp_add_inline_style(
			'feednetic-admin',
			'#wpbody-content:has(#feednetic-root) > *:not(#feednetic-root) { display: none !important; }
#wpwrap:has(#feednetic-root) #wpfooter { display: none !important; }
.feednetic-admin-page #screen-meta, .feednetic-admin-page #screen-meta-links { display: none !important; }
.feednetic-admin-page #wpbody, .feednetic-admin-page #wpbody-content { float: none !important; }
.feednetic-admin-page #wpbody-content { padding-bottom: 0 !important; }
.feednetic-admin-page .wrap { margin: 0 !important; padding: 0 !important; max-width: none !important; }
.feednetic-admin-page #wpcontent { padding-left: 0 !important; padding-right: 0 !important; }'
		);

		$isDev = in_array(
			wp_get_environment_type(),
			[ 'local', 'development' ],
			true
		);

		$scriptData = [
			'restUrl'        => rest_url( 'feednetic/v1' ),
			'nonce'          => wp_create_nonce( 'wp_rest' ),
			// With their content versions: the preview iframe loads these URLs directly.
			'frontendCssUrl' => \Feednetic\AssetVersion::url( 'build/style-frontend.css' ),
			'frontendJsUrl'  => \Feednetic\AssetVersion::url( 'build/frontend.js' ),
			'adminUrl'       => admin_url( 'admin.php?page=feednetic' ),
			'avatarUrl'      => get_avatar_url( get_current_user_id(), [ 'size' => 64 ] ),
			'version'        => FEEDNETIC_VERSION,
			'isDev'          => $isDev,
			'fetchIntervals' => \Feednetic\Rest\SettingsController::allowedIntervals(),
			'limits'         => \Feednetic\Limits::forScript(),
			'links'          => \Feednetic\Links::forScript(),
			// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
			'showProCard'    => (bool) apply_filters( 'feednetic/admin/show_pro_card', true ),
		];

		/**
		 * Filters the data passed to the admin app as window.feednetic_admin.
		 *
		 * @param array<string,mixed> $scriptData
		 */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$scriptData = apply_filters( 'feednetic/admin/script_data', $scriptData );

		wp_localize_script( 'feednetic-admin', 'feednetic_admin', $scriptData );

		wp_set_script_translations( 'feednetic-admin', 'feednetic', FEEDNETIC_DIR . 'languages' );
	}
}
