<?php
/**
 * Feed header template.
 *
 * Renders the header of the feed's account (avatar, name, handle, stats, bio)
 * and its Follow button when buttons_follow is enabled. A feed shows one
 * account; add-ons can replace the whole header through
 * feednetic/render/header_html.
 *
 * @package Feednetic
 * @var array<string,mixed> $source   The account's source row with profile columns.
 * @var array<string,mixed> $settings Feed settings.
 */

defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- template variables defined by TemplateLocator

if ( ! function_exists( 'feednetic_format_number' ) ) {
	/**
	 * Compact count (980, 12.4K, 1.2M). Kept for theme template overrides;
	 * the one implementation is \Feednetic\Render\NumberFormat::compact().
	 */
	function feednetic_format_number( int $n ): string {
		return \Feednetic\Render\NumberFormat::compact( $n );
	}
}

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

if ( ! function_exists( 'feednetic_header_handle' ) ) {
	/**
	 * Handle under the account name: "@username" only when the account has a
	 * real username. Facebook gives a Page without one its numeric Page ID —
	 * never shown as a handle; such a Page reads "Facebook Page". Other networks
	 * without a username show nothing. Same rule as accountHandle() in the admin.
	 *
	 * @param array<string,mixed> $src Source row.
	 */
	function feednetic_header_handle( array $src ): string {
		$username = ltrim( trim( (string) ( $src['username'] ?? '' ) ), '@' );
		if ( '' !== $username && ! ctype_digit( $username ) ) {
			return '@' . $username;
		}
		return false !== strpos( strtolower( (string) ( $src['network'] ?? '' ) ), 'facebook' )
			? __( 'Facebook Page', 'feednetic' )
			: '';
	}
}

if ( ! function_exists( 'feednetic_header_profile_url' ) ) {
	/**
	 * Public profile URL for the Follow link: the stored profile_url (from the
	 * profile refresh), else built from the network and username so the link
	 * works before the first refresh. Empty when neither is known.
	 *
	 * @param array<string,mixed> $src Source row.
	 */
	function feednetic_header_profile_url( array $src ): string {
		if ( ! empty( $src['profile_url'] ) ) {
			return (string) $src['profile_url'];
		}
		$username = trim( (string) ( $src['username'] ?? '' ), "@ \t\n\r\0\x0B" );
		if ( '' === $username ) {
			return '';
		}
		$network = strtolower( (string) ( $src['network'] ?? '' ) );
		if ( false !== strpos( $network, 'instagram' ) ) {
			return \Feednetic\Links::INSTAGRAM_PROFILE . rawurlencode( $username ) . '/';
		}
		if ( false !== strpos( $network, 'facebook' ) ) {
			return \Feednetic\Links::FACEBOOK_PROFILE . rawurlencode( $username );
		}
		return '';
	}
}


$showFollowers = ! empty( $settings['header_show_followers'] );
$showBio       = ! empty( $settings['header_show_bio'] );
$buttonsFollow = ! empty( $settings['buttons_follow'] );

if ( empty( $source ) || ! is_array( $source ) ) {
	return;
}
?>
<div class="feednetic-feed-header">
<?php
	$src     = $source;
	$network = (string) ( $src['network'] ?? '' );
	$srcName = (string) ( $src['name'] ?? '' );
	// '' when the stored file is missing (initials; a background refresh downloads it again).
	$avatarUrl  = \Feednetic\Media\AvatarFile::url( $src );
	$profileUrl = feednetic_header_profile_url( $src );
	$followers  = isset( $src['followers_count'] ) && '' !== (string) $src['followers_count']
		? (int) $src['followers_count'] : null;
	$mediaCount = isset( $src['media_count'] ) && '' !== (string) $src['media_count']
		? (int) $src['media_count'] : null;
	$bio        = (string) ( $src['biography'] ?? '' );
	$iconSvg    = feednetic_network_icon_svg( $network );

	// Build network-aware follow button label: "Follow on Instagram" / "Follow on Facebook".
if ( false !== strpos( strtolower( $network ), 'instagram' ) ) {
	/* translators: network name */
	$followLabel = __( 'Follow on Instagram', 'feednetic' );
} elseif ( false !== strpos( strtolower( $network ), 'facebook' ) ) {
	/* translators: network name */
	$followLabel = __( 'Follow on Facebook', 'feednetic' );
} else {
	$followLabel = __( 'Follow', 'feednetic' );
}
?>
	<div class="feednetic-header-single">
		<?php
		$singleInitial = '' !== $srcName
			? mb_strtoupper( mb_substr( $srcName, 0, 1, 'UTF-8' ), 'UTF-8' )
			: '?';
		?>
		<div class="feednetic-header-single__avatar" aria-hidden="true">
			<?php // Initials under the image: they show if the image is missing or fails to load (no script needed). ?>
			<span class="feednetic-avatar-initials" aria-hidden="true"><?php echo esc_html( $singleInitial ); ?></span>
			<?php if ( '' !== $avatarUrl ) : ?>
			<img
				src="<?php echo esc_url( $avatarUrl ); ?>"
				alt=""
				width="48"
				height="48"
				loading="lazy"
				decoding="async"
			>
			<?php endif; ?>
		</div>
		<div class="feednetic-header-single__meta">
			<?php if ( '' !== $srcName ) : ?>
			<div class="feednetic-header-single__name"><?php echo esc_html( $srcName ); ?></div>
			<?php endif; ?>
			<?php
			// Render handle and follower/post stats on a single row, separated by ` · `.
			$handleParts = array();
			$handle      = feednetic_header_handle( $src );
			if ( '' !== $handle ) {
				$handleParts[] = esc_html( $handle );
			}
			$statsHtml = '';
			if ( $showFollowers ) {
				$statParts = array();
				if ( null !== $followers ) {
					$statParts[] = esc_html( feednetic_format_number( $followers ) ) . ' ' . esc_html__( 'followers', 'feednetic' );
				}
				if ( null !== $mediaCount ) {
					$statParts[] = esc_html( feednetic_format_number( $mediaCount ) ) . ' ' . esc_html__( 'posts', 'feednetic' );
				}
				if ( ! empty( $statParts ) ) {
					// Own span (with its separator) so the editor preview can hide it.
					$statsHtml = '<span class="feednetic-header-single__stats">' . ( empty( $handleParts ) ? '' : ' &middot; ' ) . implode( ' &middot; ', $statParts ) . '</span>';
				}
			}
			if ( ! empty( $handleParts ) || '' !== $statsHtml ) :
				?>
			<div class="feednetic-header-single__handle"><?php echo wp_kses( implode( ' &middot; ', $handleParts ) . $statsHtml, [ 'span' => [ 'class' => true ] ] ); ?></div>
			<?php endif; ?>
			<?php if ( $showBio && '' !== $bio ) : ?>
			<p class="feednetic-header-single__bio"><?php echo esc_html( $bio ); ?></p>
			<?php endif; ?>
		</div>
		<?php if ( $buttonsFollow && '' !== $profileUrl ) : ?>
		<div class="feednetic-header-single__follow">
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
				<?php echo esc_html( $followLabel ); ?>
			</a>
		</div>
		<?php endif; ?>
	</div>
</div>
