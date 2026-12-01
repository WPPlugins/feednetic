<?php
/**
 * Uninstall handler. Removes everything Feednetic stored — tables, options,
 * transients, user meta, scheduled actions and uploads/feednetic/ — but only
 * when the user turned on "Delete all data when the plugin is deleted"
 * (Settings). Otherwise nothing is touched, so a reinstall keeps the feeds.
 *
 * Runs without the plugin loaded: plain WordPress APIs and SQL only.
 *
 * @package Feednetic
 */

defined( 'ABSPATH' ) || exit;
defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

// phpcs:disable WordPress.DB.DirectDatabaseQuery,WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.PreparedSQL.NotPrepared -- table names come from $wpdb->prefix only.

if ( ! function_exists( 'feednetic_uninstall_opted_in' ) ) :

	/**
	 * Whether this site opted in to deleting all data.
	 */
	function feednetic_uninstall_opted_in(): bool {
		$settings = json_decode( (string) get_option( 'feednetic_settings', '' ), true );
		return is_array( $settings ) && ! empty( $settings['delete_on_uninstall'] );
	}

	/**
	 * Removes the current site's Feednetic data.
	 */
	function feednetic_uninstall_site(): void {
		global $wpdb;

		// 1. Scheduled background jobs (Action Scheduler, group "feednetic"). The
		// library may not be loaded here, so its tables are cleaned directly.
		if ( $wpdb->prefix . 'actionscheduler_actions' === $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $wpdb->prefix . 'actionscheduler_actions' ) ) ) ) {
			$groupId = (int) $wpdb->get_var( $wpdb->prepare( "SELECT group_id FROM {$wpdb->prefix}actionscheduler_groups WHERE slug = %s", 'feednetic' ) );
			if ( $groupId > 0 ) {
				if ( $wpdb->prefix . 'actionscheduler_logs' === $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $wpdb->prefix . 'actionscheduler_logs' ) ) ) ) {
					$wpdb->query( $wpdb->prepare( "DELETE l FROM {$wpdb->prefix}actionscheduler_logs l INNER JOIN {$wpdb->prefix}actionscheduler_actions a ON a.action_id = l.action_id WHERE a.group_id = %d", $groupId ) );
				}
				$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->prefix}actionscheduler_actions WHERE group_id = %d", $groupId ) );
				$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->prefix}actionscheduler_groups WHERE group_id = %d", $groupId ) );
			}
		}

		// 2. Options and transients (feednetic_*), including Pro's.
		foreach ( [ 'feednetic\_%', '\_transient\_feednetic\_%', '\_transient\_timeout\_feednetic\_%', '\_site\_transient\_feednetic\_%', '\_site\_transient\_timeout\_feednetic\_%' ] as $pattern ) {
			$wpdb->query( $wpdb->prepare( "DELETE FROM `{$wpdb->options}` WHERE option_name LIKE %s", $pattern ) );
		}

		// 3. Tables: every {prefix}feednetic_* table (also ones added later, e.g.
		// feednetic_feed_post_overrides). The LIKE is escaped, so wp_2_… tables of
		// other sites on a network do not match the main site's prefix.
		$tables = (array) $wpdb->get_col( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $wpdb->prefix . 'feednetic_' ) . '%' ) );
		foreach ( $tables as $table ) {
			$wpdb->query( 'DROP TABLE IF EXISTS `' . esc_sql( (string) $table ) . '`' ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange
		}

		// 4. Downloaded images: uploads/feednetic/.
		if ( ! function_exists( 'WP_Filesystem' ) ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
		}
		WP_Filesystem();
		global $wp_filesystem;
		if ( $wp_filesystem instanceof \WP_Filesystem_Base ) {
			$uploads = wp_upload_dir( null, false );
			$dir     = trailingslashit( $uploads['basedir'] ) . 'feednetic';
			if ( $wp_filesystem->is_dir( $dir ) ) {
				$wp_filesystem->rmdir( $dir, true );
			}
		}

		wp_cache_delete( 'alloptions', 'options' );
	}

endif;

if ( is_multisite() ) {
	$feednetic_any = false;
	foreach ( get_sites(
		[
			'fields' => 'ids',
			'number' => 0,
		]
	) as $feednetic_site_id ) {
		switch_to_blog( (int) $feednetic_site_id );
		if ( feednetic_uninstall_opted_in() ) {
			feednetic_uninstall_site();
			$feednetic_any = true;
		}
		restore_current_blog();
	}
} else {
	$feednetic_any = feednetic_uninstall_opted_in();
	if ( $feednetic_any ) {
		feednetic_uninstall_site();
	}
}

// 5. User meta is network-wide (old admin preference).
if ( $feednetic_any ) {
	global $wpdb;
	$wpdb->query( $wpdb->prepare( "DELETE FROM `{$wpdb->usermeta}` WHERE meta_key LIKE %s", 'feednetic\_%' ) );
}
