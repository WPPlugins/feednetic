/**
 * Feednetic admin extension registry (window.wpFeednetic).
 *
 * Printed in <head> on the Feednetic screen (handle "feednetic-registry") so
 * add-on scripts that depend on it can register editor panels, presets,
 * settings sections etc. before the admin app mounts. Existing entries (if an
 * add-on ran first) are preserved.
 *
 * @param {Window} w The browser window.
 */
( function ( w ) {
	const r = w.wpFeednetic || {};
	const lists = [
		'editorPanels',
		'editorExtras',
		'presets',
		'settingsSections',
		'postCardActions',
		'postsFilters',
		'feedsHeaderActions',
		'feedMenuItems',
		'previewScripts',
		'previewStyles',
	];
	for ( let i = 0; i < lists.length; i++ ) {
		if ( ! Array.isArray( r[ lists[ i ] ] ) ) {
			r[ lists[ i ] ] = [];
		}
	}
	if ( ! r.settingsDefaults || typeof r.settingsDefaults !== 'object' ) {
		r.settingsDefaults = {};
	}
	function push( k ) {
		return function ( item ) {
			if ( item && typeof item === 'object' ) {
				r[ k ].push( item );
			}
			return r;
		};
	}
	r.registerEditorPanel = push( 'editorPanels' );
	r.registerEditorExtra = push( 'editorExtras' );
	r.registerPreset = push( 'presets' );
	r.registerSettingsSection = push( 'settingsSections' );
	r.registerPostCardAction = push( 'postCardActions' );
	r.registerPostsFilter = push( 'postsFilters' );
	r.registerFeedsHeaderAction = push( 'feedsHeaderActions' );
	r.registerFeedMenuItem = push( 'feedMenuItems' );
	// One component replaces the editor's account picker (the last one wins).
	r.registerAccountPicker = function ( component ) {
		if ( typeof component === 'function' ) {
			r.accountPicker = component;
		}
		return r;
	};
	r.registerPreviewScript = function ( src ) {
		if ( typeof src === 'string' && src ) {
			r.previewScripts.push( src );
		}
		return r;
	};
	// { keys: string[], css: ( settings ) => string }: settings the editor
	// preview applies on the client (no server render), and the CSS that
	// shows them. The server must render the parts (filter
	// feednetic/preview/client_toggles).
	r.registerPreviewStyle = function ( item ) {
		if (
			item &&
			Array.isArray( item.keys ) &&
			typeof item.css === 'function'
		) {
			r.previewStyles.push( item );
		}
		return r;
	};
	r.addSettingsDefaults = function ( obj ) {
		if ( obj && typeof obj === 'object' ) {
			for ( const k in obj ) {
				if ( Object.prototype.hasOwnProperty.call( obj, k ) ) {
					r.settingsDefaults[ k ] = obj[ k ];
				}
			}
		}
		return r;
	};
	w.wpFeednetic = r;
} )( window );
