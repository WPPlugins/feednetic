<?php
/**
 * Single post item template.
 *
 * Variables: $post (DB row), $media (array of done media rows), $settings
 *
 * @package Feednetic
 * @var array<string,mixed>             $post
 * @var array<int,array<string,mixed>>  $media
 * @var array<string,mixed>             $settings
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

$uploadDir     = wp_upload_dir();
$uploadBaseUrl = trailingslashit( $uploadDir['baseurl'] );
$postText      = (string) ( $post['text'] ?? '' );
$authorHandle  = (string) ( $post['author_handle'] ?? '' );
$permalink     = (string) ( $post['permalink'] ?? '' );
$postType      = sanitize_key( (string) ( $post['type'] ?? 'image' ) );
$isVideo       = 'video' === $postType;
$network       = (string) ( $post['network'] ?? '' );

// metrics may already be a PHP array (PostRepository decodes it) or a JSON string.
if ( is_array( $post['metrics'] ) ) {
	$metrics = $post['metrics'];
} else {
	$decoded = json_decode( (string) ( $post['metrics'] ?? 'null' ), true );
	$metrics = is_array( $decoded ) ? $decoded : [];
}
$likes        = isset( $metrics['likes'] ) && null !== $metrics['likes'] ? (int) $metrics['likes'] : null;
$postComments = isset( $metrics['comments'] ) && null !== $metrics['comments'] ? (int) $metrics['comments'] : null;

// Build alt text.
$trimmed = wp_trim_words( $postText, 20, '' );
if ( '' === $trimmed ) {
	$altText = '' !== $authorHandle
		// translators: %s: Instagram/social handle
		? sprintf( __( 'Post by @%s', 'feednetic' ), $authorHandle )
		: __( 'Social media post', 'feednetic' );
} else {
	$altText = $trimmed;
}
// Append metric counts for screen readers.
if ( null !== $likes || null !== $postComments ) {
	$metaParts = [];
	if ( null !== $likes ) {
		// translators: %s: number of likes, e.g. "1.2k"
		$metaParts[] = sprintf( __( '%s likes', 'feednetic' ), feednetic_format_number( $likes ) );
	}
	if ( null !== $postComments ) {
		// translators: %s: number of comments, e.g. "234"
		$metaParts[] = sprintf( __( '%s comments', 'feednetic' ), feednetic_format_number( $postComments ) );
	}
	if ( ! empty( $metaParts ) ) {
		$altText .= ' — ' . implode( ', ', $metaParts );
	}
}

// Column count per device for the sizes hint (same breakpoints as style.css).
$columnsDesktop = max( 1, (int) ( $settings['columns_desktop'] ?? 3 ) );
$columnsTablet  = max( 1, (int) ( $settings['columns_tablet'] ?? 2 ) );
$columnsMobile  = max( 1, (int) ( $settings['columns_mobile'] ?? 1 ) );
$sizesAttr      = sprintf(
	'(max-width: 599px) calc(100vw / %d), (max-width: 1023px) calc(100vw / %d), calc(100vw / %d)',
	$columnsMobile,
	$columnsTablet,
	$columnsDesktop
);

// Build srcset from first media item's variants (thumbnail).
$hasPicture  = false;
$webpSrcset  = '';
$jpgSrcset   = '';
$fallbackUrl = '';
$imgWidth    = null;
$imgHeight   = null;

if ( ! empty( $media ) ) {
	$firstMedia = $media[0];
	$variants   = json_decode( (string) ( $firstMedia['variants'] ?? '{}' ), true );

	if ( is_array( $variants ) && ! empty( $variants ) ) {
		$webpParts = [];
		$jpgParts  = [];

		foreach ( $variants as $widthKey => $formats ) {
			if ( ! is_array( $formats ) ) {
				continue;
			}
			$w = (int) $widthKey;

			if ( ! empty( $formats['webp'] ) ) {
				$webpParts[] = esc_url( $uploadBaseUrl . $formats['webp'] ) . ' ' . $w . 'w';
			}
			// Native-format fallback: jpg, png or gif (WebP when that is all there is).
			$nativePath = \Feednetic\Render\VariantFormat::fallbackPath( $formats );
			if ( '' !== $nativePath ) {
				$jpgParts[]  = esc_url( $uploadBaseUrl . $nativePath ) . ' ' . $w . 'w';
				$fallbackUrl = $uploadBaseUrl . $nativePath;
			}
		}

		if ( ! empty( $jpgParts ) ) {
			$hasPicture = true;
			$webpSrcset = implode( ', ', $webpParts );
			$jpgSrcset  = implode( ', ', $jpgParts );
			$imgWidth   = isset( $firstMedia['width'] ) && '' !== (string) $firstMedia['width']
				? (int) $firstMedia['width'] : null;
			$imgHeight  = isset( $firstMedia['height'] ) && '' !== (string) $firstMedia['height']
				? (int) $firstMedia['height'] : null;
		}
	}
}

// Build lightbox items: every post in the grid opens in the lightbox, so its
// counter matches the posts on the page. Each entry uses the best local jpg
// variant — never a CDN URL. A video shows its local thumbnail and a "Watch on
// …" link; the network player still loads only on the network (privacy mode).
if ( $isVideo ) {
	$viewLabel = false !== strpos( $network, 'instagram' )
		? __( 'Watch on Instagram', 'feednetic' )
		: ( false !== strpos( $network, 'facebook' ) ? __( 'Watch on Facebook', 'feednetic' ) : __( 'Watch video', 'feednetic' ) );
} else {
	$viewLabel = false !== strpos( $network, 'instagram' )
		? __( 'View on Instagram', 'feednetic' )
		: ( false !== strpos( $network, 'facebook' ) ? __( 'View on Facebook', 'feednetic' ) : __( 'View post', 'feednetic' ) );
}

$lightboxImages = [];
if ( $isVideo ) {
	foreach ( $media as $mediaRow ) {
		$mVariants = json_decode( (string) ( $mediaRow['variants'] ?? '{}' ), true );
		$bestPath  = is_array( $mVariants ) && ! empty( $mVariants ) ? \Feednetic\Render\VariantFormat::bestPath( $mVariants ) : '';
		if ( '' !== $bestPath ) {
			$lightboxImages[] = [
				'src'       => $uploadBaseUrl . $bestPath,
				'srcset'    => \Feednetic\Render\VariantFormat::srcset( $mVariants, $uploadBaseUrl ),
				'alt'       => $altText,
				'caption'   => $postText,
				'permalink' => $permalink,
				'viewLabel' => $viewLabel,
				'video'     => true,
			];
			break; // The thumbnail only.
		}
	}
} else {
	foreach ( $media as $mediaRow ) {
		$mVariants = json_decode( (string) ( $mediaRow['variants'] ?? '{}' ), true );
		if ( ! is_array( $mVariants ) || empty( $mVariants ) ) {
			continue;
		}
		$bestPath = \Feednetic\Render\VariantFormat::bestPath( $mVariants );
		if ( '' === $bestPath ) {
			continue;
		}
		$bestSrc          = $uploadBaseUrl . $bestPath;
		$lightboxImages[] = [
			'src'       => $bestSrc,
			// Every stored size: the lightbox loads the one that fits the screen.
			'srcset'    => \Feednetic\Render\VariantFormat::srcset( $mVariants, $uploadBaseUrl ),
			'alt'       => $altText,
			'caption'   => $postText,
			'permalink' => $permalink,
			'viewLabel' => $viewLabel,
		];
	}
}

$isTextTile = ! $hasPicture && in_array( $postType, [ 'text', 'link' ], true ) && '' !== $postText;
if ( $isTextTile ) {
	// A text-only post opens in the lightbox like the others: its text is
	// shown where an image would be.
	$lightboxImages[] = [
		'src'       => '',
		'text'      => $postText,
		'alt'       => $altText,
		'caption'   => '',
		'permalink' => $permalink,
		'viewLabel' => $viewLabel,
	];
}

// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
$lightboxImages = (array) apply_filters( 'feednetic/render/lightbox_items', $lightboxImages, $post, $settings );

$imageCount = count( $lightboxImages );
// "Open posts in lightbox" (feed setting, default on). Off: the tile links to the post.
$lightboxOn   = ! array_key_exists( 'lightbox', $settings ) || ! empty( $settings['lightbox'] );
$showLightbox = $lightboxOn && $imageCount > 0;
$lbJsonRaw    = $showLightbox ? wp_json_encode( $lightboxImages ) : false;
$lbJson       = ( false !== $lbJsonRaw && '' !== $lbJsonRaw ) ? $lbJsonRaw : '[]';
$isText       = in_array( $postType, [ 'text', 'link' ], true );

$postClasses = [ 'feednetic-post', 'feednetic-post--' . $postType ];
// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
$postClasses = array_map( 'sanitize_html_class', (array) apply_filters( 'feednetic/render/post_classes', $postClasses, $post, $settings ) );

$postAttrs = [
	'data-feednetic-post-id' => (string) ( $post['id'] ?? '' ),
];
// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
$postAttrs          = (array) apply_filters( 'feednetic/render/post_attrs', $postAttrs, $post, $settings );
$postAttrs['class'] = implode( ' ', array_filter( $postClasses ) );

// Editor preview only: the image is still downloading. A loading tile
// (spinner + "Downloading image…") instead of no tile; the editor re-renders
// the preview until the image is ready. The page never gets this flag.
$previewPending = ! $hasPicture
	&& ! empty( $settings['_preview_pending'] )
	&& in_array( (int) ( $post['id'] ?? 0 ), array_map( 'intval', (array) $settings['_preview_pending'] ), true );
if ( $previewPending ) {
	?>
<article class="feednetic-post feednetic-post--pending" data-feednetic-post-id="<?php echo esc_attr( (string) ( $post['id'] ?? '' ) ); ?>" data-feednetic-pending="1">
	<div class="feednetic-post__pending" role="status">
		<span class="feednetic-post__spinner" aria-hidden="true"></span>
		<span class="feednetic-post__pending-text"><?php esc_html_e( 'Downloading image…', 'feednetic' ); ?></span>
	</div>
</article>
	<?php
	return;
}

// Nothing to show (no usable image and no text): render no tile at all,
// never an empty box.
if ( ! $hasPicture && ! ( $isText && '' !== $postText ) ) {
	return;
}

// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
do_action( 'feednetic/render/before_item', $post, $settings );
?>
<article <?php echo \Feednetic\Render\HtmlAttributes::render( $postAttrs ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by HtmlAttributes ?>>
	<?php if ( ! $hasPicture && $isText && '' !== $postText ) : ?>
		<?php // Text-only post: a tile like the image tiles (same size and radius), text clamped by CSS. ?>
	<a
		href="<?php echo esc_url( $permalink ); ?>"
		class="feednetic-post__text-card"
		<?php if ( $showLightbox ) : ?>
		data-feednetic-lightbox="<?php echo esc_attr( $lbJson ); ?>"
		<?php else : ?>
		target="_blank"
		rel="noopener noreferrer"
		<?php endif; ?>
		aria-label="<?php echo esc_attr( $altText ); ?>"
	>
		<?php
		echo \Feednetic\Render\NetworkBadge::svg( $network, 20, 'feednetic-post__text-card-badge' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from constants and integers
		?>
		<span class="feednetic-post__text-card-body"><?php echo esc_html( wp_trim_words( $postText, 80, '…' ) ); ?></span>
		<?php if ( 'link' === $postType ) : ?>
		<span class="feednetic-post__link-icon" aria-hidden="true">↗</span>
		<?php endif; ?>
	</a>
	<?php endif; ?>
	<?php if ( $hasPicture ) : ?>
	<a
		href="<?php echo esc_url( $permalink ); ?>"
		class="feednetic-post__image-link"
		<?php if ( $showLightbox ) : ?>
		data-feednetic-lightbox="<?php echo esc_attr( $lbJson ); ?>"
		<?php else : ?>
		target="_blank"
		rel="noopener noreferrer"
		<?php endif; ?>
		aria-label="<?php echo esc_attr( $altText ); ?>"
	>
		<picture>
			<?php if ( '' !== $webpSrcset ) : ?>
			<source
				type="image/webp"
				srcset="<?php echo esc_attr( $webpSrcset ); ?>"
				sizes="<?php echo esc_attr( $sizesAttr ); ?>"
			>
			<?php endif; ?>
			<img
				src="<?php echo esc_url( $fallbackUrl ); ?>"
				srcset="<?php echo esc_attr( $jpgSrcset ); ?>"
				sizes="<?php echo esc_attr( $sizesAttr ); ?>"
				alt="<?php echo esc_attr( $altText ); ?>"
				<?php if ( null !== $imgWidth ) : ?>
				width="<?php echo esc_attr( (string) $imgWidth ); ?>"
				<?php endif; ?>
				<?php if ( null !== $imgHeight ) : ?>
				height="<?php echo esc_attr( (string) $imgHeight ); ?>"
				<?php endif; ?>
				loading="lazy"
				decoding="async"
			>
		</picture>
		<?php if ( $isVideo ) : ?>
		<span class="feednetic-post__play" aria-hidden="true"></span>
		<?php endif; ?>
		<?php if ( $imageCount > 1 ) : ?>
		<span class="feednetic-post__count" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><rect x="7" y="2" width="14" height="14" rx="2"/><rect x="3" y="8" width="14" height="14" rx="2"/></svg></span>
		<?php endif; ?>
		<?php
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		do_action( 'feednetic/render/post_overlay', $post, $settings, $metrics );
		?>
	</a>
	<?php endif; ?>
	<?php
	/**
	 * Inside the tile, after (not inside) its link: add-ons place their own
	 * controls here, e.g. Pro's shop button when the lightbox is off.
	 *
	 * @param array<string,mixed> $post     Post row.
	 * @param array<string,mixed> $settings Feed settings.
	 * @param bool                $lightbox Whether this tile opens the lightbox.
	 */
	// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
	do_action( 'feednetic/render/post_actions', $post, $settings, $showLightbox );
	?>
	<?php
	// Captions are shown only in the lightbox, not below images in the grid.
	// Retained here as a comment; lightbox data already carries the caption.
	?>
</article>
<?php
// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
do_action( 'feednetic/render/after_item', $post, $settings );
