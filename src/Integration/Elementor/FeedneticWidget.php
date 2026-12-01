<?php
/**
 * Elementor widget for rendering a Feednetic feed.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Integration\Elementor;

defined( 'ABSPATH' ) || exit;

use Feednetic\Render\FeedRenderer;
use Feednetic\Repository\FeedRepository;

/**
 * Registers the Feednetic feed widget inside Elementor.
 *
 * Only loaded when Elementor is active (the elementor/loaded action has fired).
 * The widget renders the same server-side HTML as the shortcode and block.
 */
final class FeedneticWidget extends \Elementor\Widget_Base {

	/** @var FeedRenderer|null */
	private $renderer = null;

	/** @var FeedRepository|null */
	private $feeds = null;

	/**
	 * @param array<string,mixed> $data Widget data.
	 * @param array<string,mixed>|null $args Widget default arguments.
	 */
	public function __construct( array $data = [], ?array $args = null, ?FeedRenderer $renderer = null, ?FeedRepository $feeds = null ) {
		parent::__construct( $data, $args );
		// Dependencies are injected when manually instantiating; Elementor's
		// internal factory path resolves them via the global Plugin singleton.
		if ( null !== $renderer ) {
			$this->renderer = $renderer;
		}
		if ( null !== $feeds ) {
			$this->feeds = $feeds;
		}
	}

	public function get_name(): string {
		return 'feednetic_feed';
	}

	public function get_title(): string {
		return __( 'Feednetic Feed', 'feednetic' );
	}

	public function get_icon(): string {
		return 'eicon-social-icons';
	}

	/**
	 * Loaded in the Elementor editor too, so a widget added or changed there
	 * (rendered over AJAX) gets the lightbox and carousel.
	 *
	 * @return string[]
	 */
	public function get_script_depends(): array {
		return [ 'feednetic-frontend' ];
	}

	/** @return string[] */
	public function get_style_depends(): array {
		return [ 'feednetic-frontend' ];
	}

	/** @return string[] */
	public function get_categories(): array {
		return [ 'general' ];
	}

	/** @return string[] */
	public function get_keywords(): array {
		return [ 'feednetic', 'instagram', 'facebook', 'feed', 'social' ];
	}

	protected function register_controls(): void {
		$this->start_controls_section(
			'section_feed',
			[
				'label' => __( 'Feed', 'feednetic' ),
				'tab'   => \Elementor\Controls_Manager::TAB_CONTENT,
			]
		);

		$this->add_control(
			'feed_id',
			[
				'label'   => __( 'Select feed', 'feednetic' ),
				'type'    => \Elementor\Controls_Manager::SELECT,
				'options' => $this->getFeedOptions(),
				'default' => '',
			]
		);

		$editLink = $this->buildEditLink();
		if ( '' !== $editLink ) {
			$this->add_control(
				'feed_edit_link',
				[
					'type'            => \Elementor\Controls_Manager::RAW_HTML,
					'raw'             => $editLink,
					'content_classes' => 'elementor-descriptor',
					'separator'       => 'none',
				]
			);
		}

		$this->end_controls_section();
	}

	protected function render(): void {
		$feedId = (int) $this->get_settings_for_display( 'feed_id' );
		if ( $feedId <= 0 ) {
			if ( \Elementor\Plugin::$instance->editor->is_edit_mode() ) {
				echo '<p style="padding:16px;border:1px dashed #ccc;">'
					. esc_html__( 'Select a Feednetic feed in the widget settings.', 'feednetic' )
					. '</p>';
			}
			return;
		}

		$renderer = $this->resolveRenderer();
		if ( null === $renderer ) {
			return;
		}

		$html = $renderer->render( $feedId, [], \Elementor\Plugin::$instance->editor->is_edit_mode() );
		// Trusted: FeedRenderer builds the feed from escaped template parts and
		// escapes every filtered HTML part (header, Follow row, final feed
		// HTML) with wp_kses() before it is returned.
		// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		echo $html;
	}

	/**
	 * Returns feed options for the SELECT control, keyed by feed ID.
	 *
	 * @return array<string,string>
	 */
	private function getFeedOptions(): array {
		$feeds = $this->resolveFeeds();
		if ( null === $feeds ) {
			return [];
		}

		$options = [ '' => __( '— Select a feed —', 'feednetic' ) ];
		foreach ( $feeds->findAll() as $row ) {
			$status = (string) ( $row['status'] ?? '' );
			if ( 'publish' !== $status && 'draft' !== $status ) {
				continue;
			}
			$label = trim( (string) ( $row['name'] ?? '' ) );
			if ( '' === $label ) {
				$label = __( 'Untitled feed', 'feednetic' );
			}
			if ( 'draft' === $status ) {
				$label .= ' (' . __( 'draft', 'feednetic' ) . ')';
			}
			$options[ (string) (int) $row['id'] ] = $label;
		}
		return $options;
	}

	/**
	 * Returns an HTML anchor to the Feednetic feed editor for the selected feed,
	 * or an empty string when no feed is selected.
	 */
	private function buildEditLink(): string {
		$feedId = (int) $this->get_settings( 'feed_id' );
		if ( $feedId <= 0 ) {
			return '';
		}
		$url = admin_url( 'admin.php?page=feednetic&view=feed&id=' . $feedId );
		return '<a href="' . esc_url( $url ) . '" target="_blank" rel="noopener" style="font-size:12px;">'
			. esc_html__( 'Edit this feed in Feednetic →', 'feednetic' )
			. '</a>';
	}

	private function resolveRenderer(): ?FeedRenderer {
		if ( null !== $this->renderer ) {
			return $this->renderer;
		}
		// Fallback: resolve from the plugin singleton when widget is instantiated by Elementor.
		if ( class_exists( '\Feednetic\Plugin' ) ) {
			return \Feednetic\Plugin::getInstance()->feedRenderer();
		}
		return null;
	}

	private function resolveFeeds(): ?FeedRepository {
		if ( null !== $this->feeds ) {
			return $this->feeds;
		}
		if ( class_exists( '\Feednetic\Plugin' ) ) {
			return \Feednetic\Plugin::getInstance()->feedRepository();
		}
		return null;
	}
}
