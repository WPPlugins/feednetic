<?php
/**
 * Template locator and renderer.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Render;

defined( 'ABSPATH' ) || exit;

/**
 * Locates a template file — child theme → parent theme → plugin — and renders
 * it using output buffering. The template gets its variables explicitly
 * (see TEMPLATE_VARS): each known name is assigned one by one, and the whole
 * set is also available as $args. Nothing is extracted.
 *
 * Themes may override any of the plugin's templates by copying it to
 * {theme}/feednetic/<same path> (e.g. feednetic/post.php,
 * feednetic/layouts/grid.php), like WooCommerce. The lookup is safe:
 * - only names of templates the plugin itself ships can be overridden;
 * - a name is lower-case letters, digits, "-", "_" and "/" ending in ".php"
 *   (no "..", no absolute paths, no other extensions);
 * - a theme file must resolve inside that theme's feednetic/ folder.
 */
final class TemplateLocator {

	/** Folder inside a theme that holds template overrides. */
	public const THEME_FOLDER = 'feednetic';

	public function locate( string $relPath ): string {
		if ( ! self::isValidName( $relPath ) ) {
			return '';
		}
		$pluginFile = FEEDNETIC_DIR . 'templates/' . $relPath;
		if ( ! is_file( $pluginFile ) ) {
			// Not a template the plugin ships: never looked up in a theme either.
			return '';
		}

		$themeDirs = array_unique( [ get_stylesheet_directory(), get_template_directory() ] );
		foreach ( $themeDirs as $themeDir ) {
			$base = trailingslashit( (string) $themeDir ) . self::THEME_FOLDER;
			$file = $base . '/' . $relPath;
			if ( is_file( $file ) && self::isInside( $file, $base ) ) {
				return $file;
			}
		}

		return $pluginFile;
	}

	/**
	 * A template name: lower-case path segments ending in ".php".
	 */
	public static function isValidName( string $relPath ): bool {
		return 1 === preg_match( '#^[a-z0-9][a-z0-9_-]*(?:/[a-z0-9][a-z0-9_-]*)*\.php$#', $relPath );
	}

	/**
	 * Whether $file resolves (symlinks followed) to a path inside $base.
	 */
	private static function isInside( string $file, string $base ): bool {
		$realFile = realpath( $file );
		$realBase = realpath( $base );
		return false !== $realFile && false !== $realBase
			&& 0 === strpos( $realFile, rtrim( $realBase, '/\\' ) . DIRECTORY_SEPARATOR );
	}

	/**
	 * The variables templates (and theme overrides of them) use. render()
	 * defines each one in the template's scope; one the caller did not pass
	 * is null, so a template's isset() / ?? fallback applies as before.
	 * Any other value passed is reachable through $args.
	 */
	public const TEMPLATE_VARS = [
		'feed',
		'settings',
		'posts',
		'mediaByPost',
		'locator',
		'layoutTemplate',
		'source',
		'hasMore',
		'nextOffset',
		'perPage',
		'post',
		'media',
		'processing',
	];

	/**
	 * Locates and renders a template file with the given variables.
	 * Returns the rendered output string.
	 *
	 * @param array<string,mixed> $vars
	 */
	public function render( string $relPath, array $vars = [] ): string {
		$path = $this->locate( $relPath );
		if ( '' === $path ) {
			return '';
		}

		ob_start();
		self::includeTemplate( $path, $vars );
		return (string) ob_get_clean();
	}

	/**
	 * Includes $templateFile in a scope that holds only the template
	 * variables, each assigned explicitly (no extract()), plus $args.
	 *
	 * @param array<string,mixed> $args
	 */
	private static function includeTemplate( string $templateFile, array $args ): void {
		// Read by the included template (and by theme overrides) under these names.
		$feed           = $args['feed'] ?? null;
		$settings       = $args['settings'] ?? null;
		$posts          = $args['posts'] ?? null;
		$mediaByPost    = $args['mediaByPost'] ?? null;
		$locator        = $args['locator'] ?? null;
		$layoutTemplate = $args['layoutTemplate'] ?? null;
		$source         = $args['source'] ?? null;
		$hasMore        = $args['hasMore'] ?? null;
		$nextOffset     = $args['nextOffset'] ?? null;
		$perPage        = $args['perPage'] ?? null;
		$post           = $args['post'] ?? null;
		$media          = $args['media'] ?? null;
		$processing     = $args['processing'] ?? null;

		// phpcs:ignore WordPressVIPMinimum.Files.IncludingFile.UsingVariable -- a path from locate(): a plugin template or a checked theme override
		include $templateFile;
	}
}
