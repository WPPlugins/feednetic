/**
 * window.wpFeednetic — admin extension registry.
 *
 * The registry object and its register* functions are created by an inline
 * script printed in <head> (assets/js/registry.js), so add-on scripts that
 * depend on the 'feednetic-registry' handle can register before this app mounts.
 * This module only reads it, with safe fallbacks.
 */
import type { createElement } from '@wordpress/element';
import type { Feed, FeedSettings, ModerationPost, Source } from './types';

/** A function component (add-ons use wp.element, the same React as the app). */
type ComponentType< P = Record< string, never > > = (
	props: P
) => ReturnType< typeof createElement > | null;

export type EditorTabId = 'content' | 'layout' | 'style';

/** Props every editor panel receives. */
export interface EditorPanelProps {
	feedId: number | null;
	settings: FeedSettings;
	onSetting: ( key: string, value: unknown ) => void;
	onApplyPartial: ( partial: Record< string, unknown > ) => void;
	sources: Source[];
	selectedSources: number[];
	/** Add-on editor state (see EditorExtra), keyed by extra key. */
	extras: Record< string, unknown >;
	setExtra: ( key: string, value: unknown ) => void;
}

/**
 * Named places inside a tab where add-on panels render (instead of at the
 * end of the tab). Content tab: 'accounts' (under the "Accounts" label,
 * above the account list). Layout tab: 'display' (after the post display
 * toggles), 'header' (inside the Header section, under "Show bio"; only
 * while the header is on), 'buttons' (end of the Buttons section).
 */
export type EditorSection = 'accounts' | 'display' | 'header' | 'buttons';

export interface EditorPanel {
	id: string;
	tab: EditorTabId;
	/** Where in the tab; omitted = at the end of the tab. */
	section?: EditorSection;
	/** Lower renders first. Built-in sections sit between 10 and 90. */
	order?: number;
	component: ComponentType< EditorPanelProps >;
}

/**
 * Add-on state kept by the feed editor next to settings. Loaded from the feed
 * response key `key`, sent with preview and save requests under `key`.
 */
export interface EditorExtra {
	key: string;
	default: unknown;
	/** Called for every postMessage from the preview iframe. */
	onPreviewMessage?: (
		data: unknown,
		value: unknown,
		setValue: ( next: unknown ) => void
	) => void;
}

/**
 * A Style tab template: visual values only (gap, radius, overlay look,
 * colours). Layout, columns, count, header, buttons and filters are never
 * applied from a template — they belong to the Content and Layout tabs.
 */
export interface FeedPreset {
	/** Stable id stored in the feed (style_template); defaults to the name as a slug. */
	id?: string;
	name: string;
	settings: Partial< FeedSettings > & Record< string, unknown >;
	thumb?: ComponentType;
}

export interface SettingsSectionProps {
	settings: Record< string, unknown >;
	onChange: ( key: string, value: unknown ) => void;
}

export interface SettingsSection {
	id: string;
	component: ComponentType< SettingsSectionProps >;
}

export interface PostCardActionProps {
	post: ModerationPost;
	/** Merges a patch into the cached post (after the add-on saved it). */
	onChange: ( patch: Partial< ModerationPost > ) => void;
}

export interface PostCardAction {
	id: string;
	/**
	 * Where the component renders: over the thumbnail (default, for status
	 * badges) or in the card's actions row under a divider ('actions'; 'body'
	 * is an older name for the same row).
	 */
	slot?: 'media' | 'body' | 'actions';
	/** Extra class names for the card, e.g. to dim a hidden post. */
	className?: ( post: ModerationPost ) => string;
	component: ComponentType< PostCardActionProps >;
}

export interface PostsFilter {
	/** Query param sent to GET /sources/{id}/posts. */
	param: string;
	label: string;
	options: Array< { value: string; label: string } >;
}

/** Shows a toast in the admin app. */
export type Notify = ( message: string, type?: 'success' | 'error' ) => void;

export interface FeedsHeaderActionProps {
	/**
	 * No connected account yet: render aria-disabled and do nothing on click
	 * (the app wraps the action in a "Connect an account first" tooltip).
	 */
	disabled: boolean;
	/** Opens the feed editor for a feed. */
	onEdit: ( feedId: number ) => void;
	/** Refetches the feeds list. */
	refresh: () => void;
	notify: Notify;
}

/** A button in the Feeds page header, rendered before "+ New feed". */
export interface FeedsHeaderAction {
	id: string;
	component: ComponentType< FeedsHeaderActionProps >;
}

/** An item in a feed's "More actions" menu, between Duplicate and Delete. */
export interface FeedMenuItem {
	id: string;
	label: string;
	icon?: ComponentType;
	onSelect: ( feed: Feed, ctx: { notify: Notify } ) => void;
}

/** Props of the editor's account picker (see registerAccountPicker). */
export interface AccountPickerProps {
	sources: Source[];
	/** The feed's account (sent as source_id), or null. */
	selected: number | null;
	onSelect: ( sourceId: number ) => void;
	/** Add-on editor state (see EditorExtra), keyed by extra key. */
	extras: Record< string, unknown >;
	setExtra: ( key: string, value: unknown ) => void;
}

/**
 * Settings an add-on lets the editor preview apply without a server render.
 * `css` returns rules for the preview iframe (e.g. hide a part that is off);
 * the server must render that part in the preview — add the keys to the
 * feednetic/preview/client_toggles filter too.
 */
export interface PreviewStyle {
	keys: string[];
	css: ( settings: Record< string, unknown > ) => string;
}

export interface WpFeednetic {
	editorPanels: EditorPanel[];
	editorExtras: EditorExtra[];
	presets: FeedPreset[];
	settingsSections: SettingsSection[];
	postCardActions: PostCardAction[];
	postsFilters: PostsFilter[];
	feedsHeaderActions: FeedsHeaderAction[];
	feedMenuItems: FeedMenuItem[];
	/**
	 * Shared components for add-on UI (set by the admin app before it mounts):
	 * Avatar (src, name, size, network → avatar with the network badge),
	 * NetworkBadge (network, size) and Select (options, value, onChange, id,
	 * aria-label — the admin's dropdown; use it instead of a native select).
	 */
	components?: Record< string, ComponentType< any > >;
	/** Replaces the editor's account picker (one feed = one account in free). */
	accountPicker?: ComponentType< AccountPickerProps >;
	/** Inline JS strings injected into the editor preview iframe. */
	previewScripts: string[];
	/** Settings the preview applies on the client, with their CSS. */
	previewStyles: PreviewStyle[];
	settingsDefaults: Record< string, unknown >;
}

declare global {
	interface Window {
		wpFeednetic?: Partial< WpFeednetic >;
	}
}

function list< K extends keyof WpFeednetic >( key: K ): WpFeednetic[ K ] {
	const value = window.wpFeednetic?.[ key ];
	return ( Array.isArray( value ) ? value : [] ) as WpFeednetic[ K ];
}

export function editorPanels(
	tab: EditorTabId,
	section?: EditorSection
): EditorPanel[] {
	return list( 'editorPanels' )
		.filter(
			( p ) =>
				p &&
				p.tab === tab &&
				p.component &&
				( p.section ?? undefined ) === section
		)
		.sort( ( a, b ) => ( a.order ?? 100 ) - ( b.order ?? 100 ) );
}

export const editorExtras = (): EditorExtra[] =>
	list( 'editorExtras' ).filter( ( e ) => e && typeof e.key === 'string' );

export const presets = (): FeedPreset[] =>
	list( 'presets' ).filter( ( p ) => p && p.name && p.settings );

export const settingsSections = (): SettingsSection[] =>
	list( 'settingsSections' ).filter( ( s ) => s && s.component );

export const postCardActions = (): PostCardAction[] =>
	list( 'postCardActions' ).filter( ( a ) => a && a.component );

export const postsFilters = (): PostsFilter[] =>
	list( 'postsFilters' ).filter( ( f ) => f && f.param );

export const feedsHeaderActions = (): FeedsHeaderAction[] =>
	list( 'feedsHeaderActions' ).filter( ( a ) => a && a.component );

export const feedMenuItems = (): FeedMenuItem[] =>
	list( 'feedMenuItems' ).filter(
		( m ) => m && m.label && typeof m.onSelect === 'function'
	);

export function accountPicker(): ComponentType< AccountPickerProps > | null {
	const c = window.wpFeednetic?.accountPicker;
	return typeof c === 'function' ? c : null;
}

export const previewStyles = (): PreviewStyle[] =>
	list( 'previewStyles' ).filter(
		( p ) => p && Array.isArray( p.keys ) && typeof p.css === 'function'
	);

export const previewScripts = (): string[] =>
	list( 'previewScripts' ).filter( ( s ) => typeof s === 'string' );

export function settingsDefaults(): Record< string, unknown > {
	const d = window.wpFeednetic?.settingsDefaults;
	return d && typeof d === 'object' ? d : {};
}
