import {
	useState,
	useEffect,
	useRef,
	useCallback,
	useMemo,
	Fragment,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
	Monitor,
	Tablet,
	Smartphone,
	Check,
	Pencil,
	X,
	MoreHorizontal,
} from 'lucide-react';
import {
	getFeed,
	getSources,
	createFeed,
	updateFeed,
	getPreview,
	deleteFeed,
	refreshSource,
} from './api';
import { sourceStatus } from './sourceStatus';
import type { FeedSettings, Source } from './types';

import { Tabs } from './components/Tabs';
import { Toggle } from './components/Toggle';
import { Slider } from './components/Slider';
import { Stepper } from './components/Stepper';
import { Avatar } from './components/Avatar';
import { Skeleton } from './components/Skeleton';
import { Button } from './components/Button';
import { ConfirmDialog } from './components/ConfirmDialog';
import { CopyButton } from './components/CopyButton';
import { useToast } from './components/ToastContext';
import { ConnectModal } from './ConnectModal';
import { accountHandle } from './handle';
import { feedDisplayName } from './feedName';
import { FeedName } from './components/FeedName';
import {
	accountPicker,
	editorPanels,
	editorExtras,
	presets as registeredPresets,
	previewScripts,
	previewStyles,
	settingsDefaults,
} from './registry';
import type { EditorPanelProps, EditorSection, EditorTabId } from './registry';

// ── Types ─────────────────────────────────────────────────────────────────────

type Device = 'desktop' | 'tablet' | 'mobile';

const FIXED_WIDTHS: Record< Device, number | null > = {
	desktop: null,
	tablet: 768,
	mobile: 390,
};
type Tab = 'content' | 'layout' | 'style';

interface Props {
	feedId: number | null;
	onBack: () => void;
	onDirtyChange?: ( dirty: boolean ) => void;
}

// ── Defaults ──────────────────────────────────────────────────────────────────

const DEFAULT_SETTINGS: FeedSettings = {
	layout: 'grid',
	count: 12,
	columns_desktop: 4,
	columns_tablet: 3,
	columns_mobile: 2,
	lightbox: true,
	header_enabled: true,
	header_show_followers: true,
	header_show_bio: false,
	buttons_follow: true,
	buttons_load_more: true,
	load_more: true,
	style_gap: 8,
	style_radius: 6,
	hide_fb_page_updates: true,
	include_text_posts: false,
};

/** Built-in defaults merged with defaults registered by add-ons. */
function defaultSettings(): FeedSettings {
	return { ...DEFAULT_SETTINGS, ...settingsDefaults() } as FeedSettings;
}

/** Initial add-on editor state, one entry per registered extra. */
function defaultExtras(): Record< string, unknown > {
	const out: Record< string, unknown > = {};
	for ( const extra of editorExtras() ) {
		out[ extra.key ] = extra.default;
	}
	return out;
}

/**
 * Renders panels add-ons registered for one editor tab.
 * @param root0
 * @param root0.tab
 * @param root0.section
 * @param root0.panelProps
 */
function RegisteredPanels( {
	tab,
	section,
	panelProps,
}: {
	tab: EditorTabId;
	section?: EditorSection;
	panelProps: EditorPanelProps;
} ) {
	const panels = editorPanels( tab, section );
	if ( panels.length === 0 ) {
		return null;
	}
	return (
		<>
			{ panels.map( ( panel ) => {
				const Panel = panel.component;
				return (
					<div
						key={ panel.id }
						className="fn-editor-ext-panel"
						data-panel={ panel.id }
					>
						<Panel { ...panelProps } />
					</div>
				);
			} ) }
		</>
	);
}

const DEVICE_COL_KEY: Record< Device, keyof FeedSettings > = {
	desktop: 'columns_desktop',
	tablet: 'columns_tablet',
	mobile: 'columns_mobile',
};

// ── Inline name editor ────────────────────────────────────────────────────────

interface InlineNameProps {
	value: string;
	onChange: ( v: string ) => void;
}

function InlineName( { value, onChange }: InlineNameProps ) {
	const [ editing, setEditing ] = useState( false );
	const [ draft, setDraft ] = useState( value );
	const inputRef = useRef< HTMLInputElement >( null );

	function start() {
		setDraft( value );
		setEditing( true );
		setTimeout( () => inputRef.current?.select(), 0 );
	}

	function commit() {
		const trimmed = draft.trim().slice( 0, 191 ) || value;
		onChange( trimmed );
		setEditing( false );
	}

	function cancel() {
		setDraft( value );
		setEditing( false );
	}

	if ( editing ) {
		return (
			<div className="fn-inline-name-editing">
				<input
					ref={ inputRef }
					className="fn-inline-name-input"
					value={ draft }
					maxLength={ 191 }
					onChange={ ( e ) => setDraft( e.target.value ) }
					onKeyDown={ ( e ) => {
						if ( e.key === 'Enter' ) {
							e.preventDefault();
							commit();
						}
						if ( e.key === 'Escape' ) {
							e.preventDefault();
							cancel();
						}
					} }
				/>
				<button
					type="button"
					className="fn-inline-name-cancel"
					onClick={ cancel }
					aria-label={ __( 'Cancel rename', 'feednetic' ) }
				>
					<X size={ 14 } />
				</button>
				<button
					type="button"
					className="fn-inline-name-confirm"
					onClick={ commit }
					aria-label={ __( 'Confirm rename', 'feednetic' ) }
				>
					<Check size={ 14 } />
				</button>
			</div>
		);
	}

	return (
		<div
			className="fn-inline-name-group"
			onClick={ start }
			title={ __( 'Click to rename', 'feednetic' ) }
			role="button"
			tabIndex={ 0 }
			onKeyDown={ ( e ) => {
				if ( e.key === 'Enter' || e.key === ' ' ) {
					start();
				}
			} }
		>
			<FeedName name={ value } className="fn-inline-name" />
			<Pencil
				className="fn-inline-name-pen"
				size={ 14 }
				aria-hidden="true"
			/>
		</div>
	);
}

// ── Status pill (read-only) ────────────────────────────────────────────────────

function StatusPill( { value }: { value: 'publish' | 'draft' } ) {
	return (
		<span
			className={ `fn-pill fn-pill--dot ${
				value === 'publish' ? 'fn-pill--published' : 'fn-pill--neutral'
			}` }
		>
			<span className="fn-pill__dot" />
			{ value === 'publish'
				? __( 'Published', 'feednetic' )
				: __( 'Draft', 'feednetic' ) }
		</span>
	);
}

// ── Device switcher ───────────────────────────────────────────────────────────

interface DeviceSwitcherProps {
	device: Device;
	onChange: ( d: Device ) => void;
}

function DeviceSwitcher( { device, onChange }: DeviceSwitcherProps ) {
	const DEVICES: Array< {
		id: Device;
		Icon: typeof Monitor;
		label: string;
	} > = [
		{
			id: 'desktop',
			Icon: Monitor,
			label: __( 'Desktop (1200px)', 'feednetic' ),
		},
		{
			id: 'tablet',
			Icon: Tablet,
			label: __( 'Tablet (768px)', 'feednetic' ),
		},
		{
			id: 'mobile',
			Icon: Smartphone,
			label: __( 'Mobile (390px)', 'feednetic' ),
		},
	];

	return (
		<div
			className="fn-device-switcher"
			role="group"
			aria-label={ __( 'Preview device', 'feednetic' ) }
		>
			{ DEVICES.map( ( { id, Icon, label } ) => (
				<button
					key={ id }
					type="button"
					title={ label }
					aria-label={ label }
					aria-pressed={ id === device }
					onClick={ () => onChange( id ) }
					className={ `fn-device-btn${
						id === device ? ' fn-device-btn--active' : ''
					}` }
				>
					<Icon size={ 14 } />
				</button>
			) ) }
		</div>
	);
}

// ── Layout cards ──────────────────────────────────────────────────────────────

function GridIcon() {
	return (
		<svg
			width="36"
			height="24"
			viewBox="0 0 36 24"
			fill="none"
			aria-hidden="true"
		>
			{ [ 0, 1, 2, 3, 4, 5 ].map( ( i ) => (
				<rect
					key={ i }
					x={ ( i % 3 ) * 13 }
					y={ Math.floor( i / 3 ) * 13 }
					width={ 10 }
					height={ 10 }
					rx={ 1.5 }
					fill="currentColor"
				/>
			) ) }
		</svg>
	);
}

function CarouselIcon() {
	return (
		<svg
			width="36"
			height="24"
			viewBox="0 0 36 24"
			fill="none"
			aria-hidden="true"
		>
			<rect
				x="0"
				y="4"
				width="8"
				height="16"
				rx="1.5"
				fill="currentColor"
				opacity="0.4"
			/>
			<rect
				x="10"
				y="2"
				width="16"
				height="20"
				rx="1.5"
				fill="currentColor"
			/>
			<rect
				x="28"
				y="4"
				width="8"
				height="16"
				rx="1.5"
				fill="currentColor"
				opacity="0.4"
			/>
		</svg>
	);
}

// ── Content tab ───────────────────────────────────────────────────────────────

interface ContentTabProps {
	sources: Source[];
	selectedSources: number[];
	onToggle: ( id: number ) => void;
	settings: FeedSettings;
	onSetting: < K extends keyof FeedSettings >(
		key: K,
		val: FeedSettings[ K ]
	) => void;
	onConnect: () => void;
	publishError: boolean;
	panelProps: EditorPanelProps;
}

function ContentTab( {
	sources,
	selectedSources,
	onToggle,
	settings,
	onSetting,
	onConnect,
	publishError,
	panelProps,
}: ContentTabProps ) {
	const hasFacebook = selectedSources.some( ( id ) => {
		const src = sources.find( ( s ) => s.id === id );
		return src && src.platform === 'facebook';
	} );

	// A feed shows one account: radio buttons. An add-on may replace the
	// picker (wpFeednetic.registerAccountPicker).
	const Picker = accountPicker();

	const qc = useQueryClient();
	const { addToast } = useToast();
	const retryMut = useMutation( {
		mutationFn: ( id: number ) => refreshSource( id ),
		onSuccess: () => {
			addToast( __( 'Refresh scheduled', 'feednetic' ), 'success' );
			qc.invalidateQueries( { queryKey: [ 'sources' ] } );
		},
		onError: ( err: Error ) => addToast( err.message, 'error' ),
	} );

	const accountsUrl =
		( window.feednetic_admin?.adminUrl ?? '' ).replace(
			/([?&])view=[^&]*/,
			''
		) + '&view=accounts';

	return (
		<div>
			{ publishError && (
				<div className="fn-inline-error" role="alert">
					{ __(
						'Select at least one account to publish this feed.',
						'feednetic'
					) }
				</div>
			) }

			<p className="fn-editor-section-label">
				{ __( 'Accounts', 'feednetic' ) }
			</p>
			<RegisteredPanels
				tab="content"
				section="accounts"
				panelProps={ panelProps }
			/>

			{ sources.length === 0 && (
				<p className="fn-editor-empty-hint">
					{ __( 'No accounts connected yet.', 'feednetic' ) }
				</p>
			) }
			{ sources.length > 0 && Picker && (
				<Picker
					sources={ sources }
					selected={ selectedSources[ 0 ] ?? null }
					onSelect={ onToggle }
					extras={ panelProps.extras }
					setExtra={ panelProps.setExtra }
				/>
			) }
			{ sources.length > 0 && ! Picker && (
				<div
					className="fn-account-rows"
					role="radiogroup"
					aria-label={ __( 'Accounts', 'feednetic' ) }
				>
					{ sources.map( ( src ) => {
						const checked = selectedSources.includes( src.id );
						const view = sourceStatus(
							src.status === 'expired'
								? { ...src, ui_status: 'expired' }
								: src
						);
						return (
							<div
								key={ src.id }
								className="fn-account-row"
								onClick={ () => onToggle( src.id ) }
								role="radio"
								aria-checked={ checked }
								tabIndex={ 0 }
								onKeyDown={ ( e ) => {
									if ( e.key === ' ' || e.key === 'Enter' ) {
										e.preventDefault();
										onToggle( src.id );
									}
								} }
							>
								<Avatar
									src={ src.avatar_url }
									name={ src.name }
									size={ 28 }
									network={ src.platform }
								/>
								<div className="fn-account-row__info">
									<div className="fn-account-row__name">
										{ src.name }
									</div>
									{ accountHandle( src ) && (
										<div className="fn-account-row__handle">
											{ accountHandle( src ) }
										</div>
									) }
									{ view.status !== 'active' && (
										<div
											className={ `fn-account-row__status fn-account-row__status--${ view.tone }` }
											data-status={ view.status }
										>
											{ view.label }
											{ view.detail &&
												' · ' + view.detail }
											{ view.action === 'reconnect' && (
												<>
													{ ' · ' }
													<a
														href={ accountsUrl }
														className="fn-account-row__action"
														onClick={ ( e ) =>
															e.stopPropagation()
														}
													>
														{ view.actionLabel }
													</a>
												</>
											) }
											{ view.action === 'retry' && (
												<>
													{ ' · ' }
													<button
														type="button"
														className="fn-account-row__action"
														disabled={
															retryMut.isPending
														}
														onClick={ ( e ) => {
															e.stopPropagation();
															retryMut.mutate(
																src.id
															);
														} }
														onKeyDown={ ( e ) =>
															e.stopPropagation()
														}
													>
														{ view.actionLabel }
													</button>
												</>
											) }
										</div>
									) }
								</div>
								<input
									type="radio"
									name="fn-feed-account"
									className="fn-account-row__check"
									checked={ checked }
									onChange={ () => onToggle( src.id ) }
									onClick={ ( e ) => e.stopPropagation() }
									tabIndex={ -1 }
									aria-hidden="true"
								/>
							</div>
						);
					} ) }
				</div>
			) }

			<button
				type="button"
				className="fn-connect-link"
				onClick={ onConnect }
			>
				{ __( '+ Connect another account', 'feednetic' ) }
			</button>

			{ hasFacebook && (
				<>
					<div className="fn-editor-divider" />
					<Toggle
						checked={ settings.hide_fb_page_updates }
						onChange={ ( v ) =>
							onSetting( 'hide_fb_page_updates', v )
						}
						label={ __(
							'Hide Facebook profile and cover photo updates',
							'feednetic'
						) }
						hint={ __(
							'Only applies to Facebook pages.',
							'feednetic'
						) }
					/>
				</>
			) }

			<RegisteredPanels tab="content" panelProps={ panelProps } />
		</div>
	);
}

// ── Layout tab ────────────────────────────────────────────────────────────────

interface LayoutTabProps {
	settings: FeedSettings;
	onSetting: < K extends keyof FeedSettings >(
		key: K,
		val: FeedSettings[ K ]
	) => void;
	device: Device;
	panelProps: EditorPanelProps;
}

function LayoutTab( {
	settings,
	onSetting,
	device,
	panelProps,
}: LayoutTabProps ) {
	const DeviceIconMap = {
		desktop: Monitor,
		tablet: Tablet,
		mobile: Smartphone,
	};
	const DeviceIcon = DeviceIconMap[ device ];
	const colKey = DEVICE_COL_KEY[ device ];
	const colValue =
		( settings[ colKey ] as number ) ?? DEFAULT_SETTINGS[ colKey ];

	return (
		<div>
			{ /* Layout cards */ }
			<div className="fn-editor-section-label">
				{ __( 'Layout', 'feednetic' ) }
			</div>
			<div className="fn-layout-cards">
				{ ( [ 'grid', 'carousel' ] as const ).map( ( layout ) => (
					<button
						key={ layout }
						type="button"
						onClick={ () => onSetting( 'layout', layout ) }
						className={ `fn-layout-card${
							settings.layout === layout
								? ' fn-layout-card--active'
								: ''
						}` }
						aria-pressed={ settings.layout === layout }
					>
						<span className="fn-layout-card__icon">
							{ layout === 'grid' ? (
								<GridIcon />
							) : (
								<CarouselIcon />
							) }
						</span>
						<span className="fn-layout-card__label">
							{ layout === 'grid'
								? __( 'Grid', 'feednetic' )
								: __( 'Carousel', 'feednetic' ) }
						</span>
					</button>
				) ) }
			</div>

			{ /* Columns / Slides visible */ }
			<div className="fn-editor-setting fn-editor-setting--inline">
				<label
					className="fn-editor-setting__label"
					htmlFor="fn-cols-stepper"
				>
					{ settings.layout === 'carousel'
						? __( 'Slides visible', 'feednetic' )
						: __( 'Columns', 'feednetic' ) }
					<DeviceIcon size={ 13 } aria-hidden="true" />
				</label>
				<Stepper
					id="fn-cols-stepper"
					value={ colValue }
					min={ 1 }
					max={ 8 }
					onChange={ ( v ) =>
						onSetting(
							colKey as keyof FeedSettings,
							v as FeedSettings[ keyof FeedSettings ]
						)
					}
				/>
			</div>
			<div className="fn-editor-setting__hint fn-editor-setting__hint--below">
				{ __(
					'Set per device using the preview switcher.',
					'feednetic'
				) }
			</div>

			{ /* Number of posts */ }
			<div className="fn-editor-setting fn-editor-setting--inline">
				<label
					className="fn-editor-setting__label"
					htmlFor="fn-count-stepper"
				>
					{ __( 'Number of posts', 'feednetic' ) }
				</label>
				<Stepper
					id="fn-count-stepper"
					value={ settings.count }
					min={ 1 }
					max={ 50 }
					onChange={ ( v ) => onSetting( 'count', v ) }
				/>
			</div>

			{ /* Post display */ }
			<div className="fn-toggles-section">
				<div className="fn-editor-setting">
					<Toggle
						checked={ settings.lightbox }
						onChange={ ( v ) => onSetting( 'lightbox', v ) }
						label={ __( 'Open posts in lightbox', 'feednetic' ) }
					/>
				</div>
				<div className="fn-editor-setting">
					<Toggle
						checked={ settings.include_text_posts }
						onChange={ ( v ) =>
							onSetting( 'include_text_posts', v )
						}
						label={ __( 'Include text-only posts', 'feednetic' ) }
						hint={ __(
							'Show link shares and plain-text posts in the feed.',
							'feednetic'
						) }
					/>
				</div>
				<RegisteredPanels
					tab="layout"
					section="display"
					panelProps={ panelProps }
				/>
			</div>

			{ /* Header section */ }
			<hr className="fn-editor-divider" />
			<div className="fn-editor-setting fn-editor-setting--inline">
				<span className="fn-editor-section-label fn-editor-section-label--inline">
					{ __( 'Header', 'feednetic' ) }
				</span>
				<Toggle
					checked={ settings.header_enabled }
					onChange={ ( v ) => onSetting( 'header_enabled', v ) }
					label=""
				/>
			</div>
			{ settings.header_enabled && (
				<div className="fn-editor-header-sub">
					{ /* Add-on controls first (Pro: Header style, then Account to
					     feature), then the follower count / bio checkboxes. */ }
					<RegisteredPanels
						tab="layout"
						section="header"
						panelProps={ panelProps }
					/>
					<div className="fn-editor-checks">
						<label
							className="fn-header-checkbox"
							htmlFor="fn-header-show-followers"
						>
							<input
								id="fn-header-show-followers"
								type="checkbox"
								className="fn-checkbox__input"
								checked={ settings.header_show_followers }
								onChange={ ( e ) =>
									onSetting(
										'header_show_followers',
										e.target.checked
									)
								}
							/>
							<span className="fn-checkbox__label">
								{ __( 'Show follower count', 'feednetic' ) }
							</span>
						</label>
						<label
							className="fn-header-checkbox"
							htmlFor="fn-header-show-bio"
						>
							<input
								id="fn-header-show-bio"
								type="checkbox"
								className="fn-checkbox__input"
								checked={ settings.header_show_bio }
								onChange={ ( e ) =>
									onSetting(
										'header_show_bio',
										e.target.checked
									)
								}
							/>
							<span className="fn-checkbox__label">
								{ __( 'Show bio', 'feednetic' ) }
							</span>
						</label>
					</div>
				</div>
			) }

			{ /* Buttons section */ }
			<hr className="fn-editor-divider" />
			<div className="fn-editor-section-label">
				{ __( 'Buttons', 'feednetic' ) }
			</div>
			<div className="fn-editor-setting">
				<Toggle
					checked={ settings.buttons_follow }
					onChange={ ( v ) => onSetting( 'buttons_follow', v ) }
					label={ __( 'Show Follow button', 'feednetic' ) }
					hint={ __(
						'Shown in the header, or under the feed when the header is off.',
						'feednetic'
					) }
				/>
			</div>
			<div className="fn-editor-setting">
				<Toggle
					checked={
						settings.layout === 'carousel'
							? false
							: settings.buttons_load_more
					}
					onChange={ ( v ) => onSetting( 'buttons_load_more', v ) }
					label={ __( 'Show Load more button', 'feednetic' ) }
					disabled={ settings.layout === 'carousel' }
					hint={
						settings.layout === 'carousel'
							? __( 'Not used in carousel', 'feednetic' )
							: undefined
					}
				/>
			</div>
			<RegisteredPanels
				tab="layout"
				section="buttons"
				panelProps={ panelProps }
			/>
			<RegisteredPanels tab="layout" panelProps={ panelProps } />
		</div>
	);
}

// ── Templates ─────────────────────────────────────────────────────────────────

interface FeedTemplate {
	id?: string;
	name: string;
	settings: Partial< FeedSettings >;
	thumb?: () => ReturnType< typeof TemplateThumb >;
}

/** Keys a template may never set: layout and structure live in other tabs. */
const STRUCTURAL_KEY =
	/^(layout|columns_|count$|lightbox$|header_|buttons_|load_more$|include_text_posts$|hide_fb_page_updates$|keyword_|style_template$)/;

/**
 * A template's visual values only (whatever an add-on registered).
 * @param tpl
 */
function visualSettings( tpl: FeedTemplate ): Record< string, unknown > {
	return Object.fromEntries(
		Object.entries( tpl.settings ).filter(
			( [ k ] ) => ! STRUCTURAL_KEY.test( k )
		)
	);
}

function templateId( tpl: FeedTemplate ): string {
	return (
		tpl.id ??
		tpl.name
			.toLowerCase()
			.replace( /[^a-z0-9]+/g, '-' )
			.replace( /^-|-$/g, '' )
	);
}

/** Built-in presets followed by presets registered by add-ons. */
function allTemplates(): FeedTemplate[] {
	return [
		...FEED_TEMPLATES,
		...( registeredPresets() as unknown as FeedTemplate[] ),
	];
}

const FEED_TEMPLATES: FeedTemplate[] = [
	{
		id: 'classic-grid',
		name: __( 'Classic', 'feednetic' ),
		settings: {
			style_gap: 4,
			style_radius: 0,
		},
	},
];

function sameVisual( tpl: FeedTemplate, settings: FeedSettings ): boolean {
	return Object.entries( visualSettings( tpl ) ).every(
		( [ k, v ] ) =>
			( settings as unknown as Record< string, unknown > )[ k ] === v
	);
}

/**
 * The selected template: the one stored in style_template; for a feed saved
 * before that existed, the one whose visual values match; else Classic
 * (the free template — e.g. feeds of the removed "Carousel" template).
 * @param settings
 */
/**
 * Settings with Classic's style values when style_template names a template
 * that is not registered (a removed one, or an add-on's while it is
 * inactive). Layout and every other setting stay as stored. Mirrors
 * FeedSettings\StyleTemplates::resolve() on the server.
 * @param settings
 */
function resolveTemplate( settings: FeedSettings ): FeedSettings {
	const id = settings.style_template ?? '';
	if ( ! id || allTemplates().some( ( t ) => templateId( t ) === id ) ) {
		return settings;
	}
	return {
		...settings,
		...( visualSettings( FEED_TEMPLATES[ 0 ] ) as Partial< FeedSettings > ),
		style_template: templateId( FEED_TEMPLATES[ 0 ] ),
	};
}

function activeTemplate( settings: FeedSettings ): FeedTemplate {
	const templates = allTemplates();
	return (
		templates.find(
			( t ) => templateId( t ) === settings.style_template
		) ??
		templates.find( ( t ) => sameVisual( t, settings ) ) ??
		FEED_TEMPLATES[ 0 ]
	);
}

/**
 * Template icon: two small tiles drawn from the template's own gap and
 * corner radius (one scale for both: 1 icon unit = 3px, a tile stands for a
 * ~55px post), so the icon always matches what the template does — never a
 * layout.
 * @param root0
 * @param root0.template
 */
function TemplateThumb( { template }: { template: FeedTemplate } ) {
	const values = visualSettings( template );
	const px = ( key: string ) => {
		const v = Number( values[ key ] );
		return Number.isFinite( v ) && v > 0 ? v : 0;
	};
	const gap = Math.min( 12, px( 'style_gap' ) / 3 );
	const size = ( 40 - gap ) / 2;
	const radius = Math.min( size / 2, px( 'style_radius' ) / 3 );
	return (
		<svg
			width="44"
			height="28"
			viewBox="0 0 44 28"
			fill="none"
			aria-hidden="true"
			data-gap={ gap }
			data-radius={ radius }
		>
			{ [ 0, 1 ].map( ( i ) => (
				<rect
					key={ i }
					x={ 2 + i * ( size + gap ) }
					y={ ( 28 - size ) / 2 }
					width={ size }
					height={ size }
					rx={ radius }
					fill="currentColor"
				/>
			) ) }
		</svg>
	);
}

// ── Style tab ─────────────────────────────────────────────────────────────────

interface StyleTabProps {
	feedId: number | null;
	settings: FeedSettings;
	onSetting: < K extends keyof FeedSettings >(
		key: K,
		val: FeedSettings[ K ]
	) => void;
	onApplyTemplate: ( t: Partial< FeedSettings > ) => void;
	panelProps: EditorPanelProps;
}

function StyleTab( {
	feedId,
	settings,
	onSetting,
	onApplyTemplate,
	panelProps,
}: StyleTabProps ) {
	const templates = allTemplates();
	const active = activeTemplate( settings );
	// Values edited after picking a template: it stays selected, marked.
	const customized = ! sameVisual( active, settings );
	const apply = ( tpl: FeedTemplate ) =>
		onApplyTemplate( {
			...( visualSettings( tpl ) as Partial< FeedSettings > ),
			style_template: templateId( tpl ),
		} );

	// One template (free): nothing to choose — the tab starts with Gap and
	// Corner radius. With add-on templates every template is offered.
	const showTemplates = templates.length > 1;

	return (
		<div>
			{ showTemplates && (
				<>
					<div className="fn-template-section-header">
						<span className="fn-editor-section-label fn-editor-section-label--inline">
							{ __( 'Templates', 'feednetic' ) }
						</span>
						{ customized && (
							<>
								<span className="fn-template-custom-pill">
									{ __( 'Customized', 'feednetic' ) }
								</span>
								<button
									type="button"
									className="fn-link fn-link--button fn-template-reset"
									onClick={ () => apply( active ) }
								>
									{ __( 'Reset to template', 'feednetic' ) }
								</button>
							</>
						) }
					</div>
					<div className="fn-template-grid">
						{ templates.map( ( tpl ) => {
							const Thumb = tpl.thumb;
							const isActive =
								templateId( tpl ) === templateId( active );
							return (
								<button
									key={ tpl.name }
									type="button"
									className={ `fn-template-card${
										isActive
											? ' fn-template-card--active'
											: ''
									}` }
									aria-pressed={ isActive }
									onClick={ () => apply( tpl ) }
								>
									<span className="fn-template-card__thumb">
										{ Thumb ? (
											<Thumb />
										) : (
											<TemplateThumb template={ tpl } />
										) }
									</span>
									<span className="fn-template-card__name">
										{ tpl.name }
									</span>
								</button>
							);
						} ) }
					</div>
					<hr className="fn-editor-divider" />
				</>
			) }
			<Slider
				id="fn-gap-slider"
				label={ __( 'Gap between posts', 'feednetic' ) }
				value={ settings.style_gap }
				min={ 0 }
				max={ 32 }
				unit="px"
				onChange={ ( v ) => onSetting( 'style_gap', v ) }
			/>
			<Slider
				id="fn-radius-slider"
				label={ __( 'Corner radius', 'feednetic' ) }
				value={ settings.style_radius }
				min={ 0 }
				max={ 24 }
				unit="px"
				onChange={ ( v ) => onSetting( 'style_radius', v ) }
			/>
			<hr className="fn-editor-divider" />
			<p className="fn-editor-hint fn-editor-custom-styles-hint">
				{ __(
					'To add your own styles, use Appearance → Customize → Additional CSS (or the Site Editor’s Styles).',
					'feednetic'
				) }{ ' ' }
				{ feedId ? (
					<>
						{ __( 'This feed’s CSS class:', 'feednetic' ) }{ ' ' }
						<code>{ `.feednetic-feed-${ feedId }` }</code>
					</>
				) : (
					__( 'Save the feed to get its CSS class.', 'feednetic' )
				) }
			</p>
			<p className="fn-editor-style-note">
				{ __( 'Fonts and colors follow your theme.', 'feednetic' ) }
			</p>
			<RegisteredPanels tab="style" panelProps={ panelProps } />
		</div>
	);
}

// ── Client-side preview settings ──────────────────────────────────────────────
//
// Style settings only change CSS variables or show / hide parts the preview
// already rendered (the server renders every such part in the preview, see
// FeedRenderer::previewClientToggles()). They are applied inside the preview
// iframe at once — no server request, no dimming. Everything else (account,
// post count, layout, filters, …) is a data setting and re-renders on the
// server, debounced.

/** CSS variables on the feed wrapper. */
const CLIENT_VAR_KEYS = [
	'style_gap',
	'style_radius',
	'columns_desktop',
	'columns_tablet',
	'columns_mobile',
];

/** Parts the preview always renders; switched off ones are hidden by CSS. */
const CLIENT_TOGGLE_KEYS = [
	'header_enabled',
	'header_show_followers',
	'header_show_bio',
	'buttons_follow',
	'buttons_load_more',
];

/** No effect on the markup at all. */
const CLIENT_OTHER_KEYS = [ 'style_template' ];

function clientSettingKeys(): string[] {
	return [
		...CLIENT_VAR_KEYS,
		...CLIENT_TOGGLE_KEYS,
		...CLIENT_OTHER_KEYS,
		...previewStyles().flatMap( ( p ) => p.keys ),
	];
}

/**
 * The settings that need the server to render the preview again.
 * @param s
 */
function dataSettings( s: FeedSettings ): Record< string, unknown > {
	const out: Record< string, unknown > = { ...s };
	for ( const k of clientSettingKeys() ) {
		delete out[ k ];
	}
	return out;
}

interface PreviewClientState {
	vars: Record< string, string >;
	css: string;
}

function previewClientState( s: FeedSettings ): PreviewClientState {
	const n = ( v: unknown, d: number ) =>
		Number.isFinite( Number( v ) ) ? Math.max( 0, Number( v ) ) : d;
	const hide = ( selectors: string ) =>
		`${ selectors }{display:none!important}`;
	const rules: string[] = [];
	if ( ! s.header_enabled ) {
		rules.push( hide( '.feednetic-feed-header' ) );
	} else {
		// The Follow row under the posts is only for a feed without header.
		rules.push( hide( '.feednetic-follow-row' ) );
	}
	if ( ! s.buttons_follow ) {
		rules.push(
			hide( '.feednetic-follow-row,.feednetic-header-single__follow' )
		);
	}
	if ( ! s.header_show_followers ) {
		rules.push( hide( '.feednetic-header-single__stats' ) );
	}
	if ( ! s.header_show_bio ) {
		rules.push( hide( '.feednetic-header-single__bio' ) );
	}
	if ( ! s.buttons_load_more || s.layout === 'carousel' ) {
		rules.push( hide( '.feednetic-load-more-wrapper' ) );
	}
	for ( const p of previewStyles() ) {
		try {
			rules.push( String( p.css( s as never ) ?? '' ) );
		} catch {
			// A broken add-on rule must not break the preview.
		}
	}
	return {
		vars: {
			'--feednetic-gap': `${ n( s.style_gap, 8 ) }px`,
			'--feednetic-radius': `${ n( s.style_radius, 6 ) }px`,
			'--feednetic-columns-desktop': String( n( s.columns_desktop, 3 ) ),
			'--feednetic-columns-tablet': String( n( s.columns_tablet, 2 ) ),
			'--feednetic-columns-mobile': String( n( s.columns_mobile, 1 ) ),
		},
		css: rules.join( '' ),
	};
}

// Runs inside the preview iframe: the client state (CSS variables, hidden
// parts, device) — first from the document itself, then from postMessages.
const PREVIEW_IFRAME_SCRIPT = `
(function(){
function styleEl(id){var el=document.getElementById(id);if(!el){el=document.createElement('style');el.id=id;document.head.appendChild(el);}return el;}
function apply(st){if(!st)return;
if(st.device)document.documentElement.setAttribute('data-feednetic-device',st.device);
var fs=document.querySelectorAll('.feednetic-feed');for(var i=0;i<fs.length;i++){for(var k in st.vars){fs[i].style.setProperty(k,st.vars[k]);}}
styleEl('fn-preview-visibility').textContent=st.css||'';
try{window.dispatchEvent(new Event('resize'));}catch(e){}}
window.addEventListener('message',function(e){
if(!e.data)return;
if(e.data.type==='feednetic_preview_state'){apply(e.data.state);}
});
apply(window.__fnPreviewState);
})();`;

// ── Preview canvas ────────────────────────────────────────────────────────────

/** What the preview skeleton mirrors: the feed's layout for the current device. */
interface PreviewShape {
	layout: string;
	columns: number;
	header: boolean;
	gap: number;
	radius: number;
}

/**
 * Placeholder shaped like the feed (header row + tiles for the current
 * layout, columns and device), drawn in the preview frame's own box so
 * nothing moves when the real preview replaces it.
 * @param root0
 * @param root0.shape
 * @param root0.width
 * @param root0.height
 */
function PreviewSkeleton( {
	shape,
	width,
	height,
}: {
	shape: PreviewShape;
	width: number;
	height: number;
} ) {
	const cols = Math.max( 1, Math.min( 10, shape.columns || 1 ) );
	const gap = Math.max( 0, shape.gap );
	const headerH = shape.header ? 76 : 0;
	const tile = Math.max( 1, ( width - gap * ( cols - 1 ) ) / cols );
	const rows =
		shape.layout === 'carousel'
			? 1
			: Math.min(
					8,
					Math.max(
						1,
						Math.ceil( ( height - headerH ) / ( tile + gap ) )
					)
				);
	return (
		<div
			className="fn-preview-skeleton"
			role="status"
			aria-label={ __( 'Loading preview…', 'feednetic' ) }
			data-layout={ shape.layout }
			data-columns={ cols }
		>
			{ shape.header && (
				<div className="fn-preview-skeleton__header">
					<Skeleton width={ 48 } height={ 48 } radius="50%" />
					<div className="fn-preview-skeleton__header-text">
						<Skeleton width="45%" height={ 14 } />
						<Skeleton width="30%" height={ 12 } />
					</div>
					<Skeleton width={ 132 } height={ 36 } radius={ 8 } />
				</div>
			) }
			<div
				className="fn-preview-skeleton__tiles"
				style={ {
					gridTemplateColumns: `repeat( ${ cols }, minmax( 0, 1fr ) )`,
					gap,
				} }
			>
				{ Array.from( { length: cols * rows }, ( _, i ) => (
					<Skeleton
						key={ i }
						className="fn-preview-skeleton__tile"
						radius={ shape.radius }
					/>
				) ) }
			</div>
		</div>
	);
}

interface PreviewCanvasProps {
	previewHtml: string | null;
	loading: boolean;
	error: boolean;
	onRetry: () => void;
	device: Device;
	onDevice: ( d: Device ) => void;
	selectedSources: number[];
	frontendCssUrl: string;
	clientState: PreviewClientState;
	shape: PreviewShape;
	onPreviewMessage?: ( data: unknown ) => void;
}

function PreviewCanvas( {
	previewHtml,
	loading,
	error,
	onRetry,
	device,
	onDevice,
	selectedSources,
	frontendCssUrl,
	clientState,
	shape,
	onPreviewMessage,
}: PreviewCanvasProps ) {
	const canvasRef = useRef< HTMLDivElement >( null );
	const iframeRef = useRef< HTMLIFrameElement >( null );
	const [ scale, setScale ] = useState( 1 );
	const [ iframeHeight, setIframeHeight ] = useState( 600 );
	const [ iframeWidth, setIframeWidth ] = useState( 880 );
	const [ frontendCss, setFrontendCss ] = useState( '' );
	// The preview HTML is inserted only once its CSS is in (or failed to
	// load), so it never flashes unstyled (blue underlined links).
	const [ frontendCssReady, setFrontendCssReady ] = useState( false );

	useEffect( () => {
		if ( ! frontendCssUrl ) {
			return;
		}
		fetch( frontendCssUrl )
			.then( ( r ) => r.text() )
			.then( setFrontendCss )
			.catch( () => undefined )
			.finally( () => setFrontendCssReady( true ) );
	}, [ frontendCssUrl ] );

	useEffect( () => {
		if ( ! canvasRef.current ) {
			return;
		}
		const ro = new ResizeObserver( ( entries ) => {
			// canvasRef is on .fn-editor-canvas (always mounted).
			// Available card content width = canvas − wrap H-pad (40×2) − card H-pad (24×2).
			// Available card content height = canvas − toolbar (44) − wrap V-pad (20×2) − card V-pad (24×2).
			const canvasW = entries[ 0 ]?.contentRect.width ?? 0;
			const canvasH = entries[ 0 ]?.contentRect.height ?? 0;
			const w = Math.max( 1, canvasW - 80 - 48 );
			const fixed = FIXED_WIDTHS[ device ];
			const dw = fixed !== null ? fixed : w; // desktop = full width, others = fixed
			const newScale = dw > w ? w / dw : 1; // scale down only if content > available
			setIframeWidth( dw );
			setScale( newScale );
			const availH = canvasH - 44 - 40 - 48;
			setIframeHeight(
				availH > 200 ? Math.round( availH / newScale ) : 600
			);
		} );
		ro.observe( canvasRef.current );
		return () => ro.disconnect();
	}, [ device ] );

	const frontendJsUrl = window.feednetic_admin?.frontendJsUrl ?? '';

	// Forward messages from the preview iframe to add-on editor extras.
	useEffect( () => {
		function handleMessage( e: MessageEvent ) {
			if ( e.data && e.source === iframeRef.current?.contentWindow ) {
				onPreviewMessage?.( e.data );
			}
		}
		window.addEventListener( 'message', handleMessage );
		return () => window.removeEventListener( 'message', handleMessage );
	}, [ onPreviewMessage ] );

	// The client state at the time a document is built goes into it, so a
	// new preview shows the current style values from its first paint; later
	// changes arrive by postMessage (no reload).
	const stateRef = useRef( { ...clientState, device } );
	stateRef.current = { ...clientState, device };

	const previewDoc = useMemo(
		() =>
			previewHtml && ( frontendCssReady || ! frontendCssUrl )
				? `<!doctype html><html data-feednetic-device="${
						stateRef.current.device
					}"><head><meta charset="utf-8"><style>html{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:16px}body{margin:0;padding:0;background:transparent}${ frontendCss }</style></head><body>${ previewHtml }${
						frontendJsUrl
							? `<script>var feednetic={restUrl:'${
									window.feednetic_admin?.restUrl ?? ''
								}'};</script><script src="${ frontendJsUrl }"></script>`
							: ''
					}<script>window.__fnPreviewState=${ JSON.stringify(
						stateRef.current
					).replace(
						/</g,
						'\\u003c'
					) };${ PREVIEW_IFRAME_SCRIPT.replace(
						/<\/script/gi,
						'<\\/script'
					) }</script>${ previewScripts()
						.map(
							( src ) =>
								`<script>${ src.replace(
									/<\/script/gi,
									'<\\/script'
								) }</script>`
						)
						.join( '' ) }</body></html>`
				: null,
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ previewHtml, frontendCssReady, frontendCss, frontendCssUrl ]
	);

	// Two iframe slots: a refresh loads into the hidden slot and swaps in on
	// load, so the current preview stays on screen until the new one is ready.
	const [ slots, setSlots ] = useState< [ string | null, string | null ] >( [
		null,
		null,
	] );
	const [ front, setFront ] = useState< 0 | 1 >( 0 );
	// The front slot has loaded once: until then the skeleton covers it.
	const [ shown, setShown ] = useState( false );

	useEffect( () => {
		if ( ! previewDoc ) {
			return;
		}
		setSlots( ( prev ) => {
			if ( prev[ front ] === previewDoc && ! prev[ 1 - front ] ) {
				return prev;
			}
			const next: [ string | null, string | null ] = [ ...prev ];
			if ( prev[ front ] === previewDoc ) {
				next[ 1 - front ] = null; // back to the shown one: drop the pending load
			} else {
				next[ shown ? 1 - front : front ] = previewDoc;
			}
			return next;
		} );
	}, [ previewDoc, front, shown ] );

	const slotEls = useRef<
		[ HTMLIFrameElement | null, HTMLIFrameElement | null ]
	>( [ null, null ] );
	function postState( el: HTMLIFrameElement | null ) {
		el?.contentWindow?.postMessage(
			{ type: 'feednetic_preview_state', state: stateRef.current },
			'*'
		);
	}
	// Style settings and the device: applied in place, no reload, no request.
	const clientKey = JSON.stringify( [ clientState, device ] );
	useEffect( () => {
		postState( slotEls.current[ 0 ] );
		postState( slotEls.current[ 1 ] );
	}, [ clientKey ] );

	function onSlotLoad( slot: 0 | 1, doc: string | null ) {
		// Values changed while this document was loading.
		postState( slotEls.current[ slot ] );
		if ( slot === front ) {
			setShown( true );
			return;
		}
		setSlots( ( prev ) => {
			if ( prev[ slot ] !== doc ) {
				return prev; // a newer document is loading in this slot
			}
			const next: [ string | null, string | null ] = [ ...prev ];
			next[ 1 - slot ] = null;
			return next;
		} );
		setFront( slot );
		setShown( true );
	}

	const updating = shown && ( loading || slots[ 1 - front ] !== null );
	// A refresh that takes longer than 200 ms dims the current preview until
	// the new one is in; a quick one never flickers.
	const [ dimmed, setDimmed ] = useState( false );
	useEffect( () => {
		if ( ! updating ) {
			setDimmed( false );
			return;
		}
		const t = setTimeout( () => setDimmed( true ), 200 );
		return () => clearTimeout( t );
	}, [ updating ] );

	const noSources = selectedSources.length === 0;
	// Treat empty string same as null — PHP renderPreview returns '' for no posts.
	const showError = error && ! previewHtml;
	const noPosts = ! noSources && ! previewHtml && ! loading && ! showError;

	return (
		<div className="fn-editor-canvas" ref={ canvasRef }>
			<div className="fn-canvas-toolbar">
				<div className="fn-canvas-toolbar-group">
					<span className="fn-canvas-label">
						{ __( 'Live preview', 'feednetic' ) }
					</span>
					<div className="fn-canvas-sep" aria-hidden="true" />
					<DeviceSwitcher device={ device } onChange={ onDevice } />
				</div>
			</div>

			{ ( () => {
				if ( noSources ) {
					return (
						<div className="fn-preview-empty">
							{ __(
								'Select an account in the Content tab.',
								'feednetic'
							) }
						</div>
					);
				}
				if ( showError ) {
					return (
						<div className="fn-preview-empty fn-preview-error">
							<p>
								{ __( 'Preview failed to load.', 'feednetic' ) }
							</p>
							<button
								type="button"
								className="fn-btn fn-btn--secondary fn-btn--sm"
								onClick={ onRetry }
							>
								{ __( 'Retry', 'feednetic' ) }
							</button>
						</div>
					);
				}
				if ( noPosts ) {
					return (
						<div className="fn-preview-empty">
							{ __(
								'Posts are on their way — the first sync can take a minute.',
								'feednetic'
							) }
						</div>
					);
				}
				return (
					<div className="fn-preview-wrap">
						<div className="fn-preview-card">
							<div
								className={ `fn-preview-frame-outer${
									dimmed
										? ' fn-preview-frame-outer--dimmed'
										: ''
								}` }
								aria-busy={ updating || undefined }
								style={ {
									width: iframeWidth * scale,
									height: iframeHeight * scale,
								} }
							>
								{ ( [ 0, 1 ] as const ).map( ( slot ) => {
									const doc = slots[ slot ];
									if ( ! doc ) {
										return null;
									}
									const isFront = slot === front;
									return (
										<iframe
											key={ slot }
											ref={ ( el ) => {
												slotEls.current[ slot ] = el;
												if ( isFront ) {
													(
														iframeRef as {
															current: HTMLIFrameElement | null;
														}
													 ).current = el;
												}
											} }
											title={ __(
												'Feed preview',
												'feednetic'
											) }
											aria-hidden={
												isFront ? undefined : true
											}
											tabIndex={
												isFront ? undefined : -1
											}
											sandbox="allow-scripts"
											srcDoc={ doc }
											className={
												isFront
													? 'fn-preview-iframe'
													: 'fn-preview-iframe-next'
											}
											style={ {
												width: iframeWidth,
												height: iframeHeight,
												transform: `scale(${ scale })`,
												transformOrigin: 'top left',
												border: 'none',
												display: 'block',
											} }
											onLoad={ () =>
												onSlotLoad( slot, doc )
											}
										/>
									);
								} ) }
								{ ! shown && (
									<PreviewSkeleton
										shape={ shape }
										width={ iframeWidth * scale }
										height={ iframeHeight * scale }
									/>
								) }
							</div>
						</div>
					</div>
				);
			} )() }
		</div>
	);
}

// ── Main FeedEditor ───────────────────────────────────────────────────────────

const TABS = [
	{ id: 'content', label: __( 'Content', 'feednetic' ) },
	{ id: 'layout', label: __( 'Layout', 'feednetic' ) },
	{ id: 'style', label: __( 'Style', 'feednetic' ) },
];

/**
 * Delete confirmation text: where the feed is placed (if known) and that
 * placed shortcodes/blocks stop showing it.
 * @param placements
 */
function deleteFeedMessage( placements: Array< { title: string } > ): string {
	const effect = __(
		"Any [feednetic] shortcode or Feednetic block that shows this feed will stop showing it. This can't be undone.",
		'feednetic'
	);
	if ( placements.length === 0 ) {
		return effect;
	}
	return (
		sprintf(
			/* translators: %s: comma-separated page titles */
			__( 'It is placed on: %s.', 'feednetic' ),
			placements
				.map( ( p ) => p.title || __( '(no title)', 'feednetic' ) )
				.join( ', ' )
		) +
		' ' +
		effect
	);
}

export function FeedEditor( {
	feedId: initialFeedId,
	onBack,
	onDirtyChange,
}: Props ) {
	// The editor's feed id: the one it was opened with, or — after "Save draft"
	// on a new feed — the id the server gave it (the editor stays open).
	const [ feedId, setFeedId ] = useState< number | null >( initialFeedId );
	const qc = useQueryClient();
	const isNew = feedId === null;
	const { addToast } = useToast();

	// ── UI state ──────────────────────────────────────────────────────────────
	const [ activeTab, setActiveTab ] = useState< Tab >( 'content' );
	const [ device, setDevice ] = useState< Device >( 'desktop' );
	const [ mobileSection, setMobileSection ] = useState<
		'settings' | 'preview'
	>( 'settings' );
	const [ showConnect, setShowConnect ] = useState( false );
	const [ showLeaveGuard, setShowLeaveGuard ] = useState( false );
	const [ showOverflow, setShowOverflow ] = useState( false );
	const [ showDelete, setShowDelete ] = useState( false );
	const overflowRef = useRef< HTMLDivElement >( null );

	// ── Feed state ────────────────────────────────────────────────────────────
	const [ name, setName ] = useState( '' );
	const [ status, setStatus ] = useState< 'publish' | 'draft' >( 'draft' );
	const [ settings, setSettings ] =
		useState< FeedSettings >( defaultSettings );
	const [ extras, setExtras ] =
		useState< Record< string, unknown > >( defaultExtras );
	const [ selectedSources, setSelectedSources ] = useState< number[] >( [] );
	const [ publishError, setPublishError ] = useState( false );

	// ── Saved snapshot for dirty tracking ────────────────────────────────────
	const savedRef = useRef( {
		name: '',
		status: 'draft' as 'publish' | 'draft',
		settings: defaultSettings(),
		selectedSources: [] as number[],
		extras: defaultExtras(),
	} );

	const [ dirty, setDirty ] = useState( false );

	function computeDirty(
		n: string,
		st: 'publish' | 'draft',
		s: FeedSettings,
		src: number[],
		ex: Record< string, unknown > = extras
	): boolean {
		const sv = savedRef.current;
		if ( JSON.stringify( ex ) !== JSON.stringify( sv.extras ) ) {
			return true;
		}
		if ( n !== sv.name ) {
			return true;
		}
		if ( st !== sv.status ) {
			return true;
		}
		if ( JSON.stringify( s ) !== JSON.stringify( sv.settings ) ) {
			return true;
		}
		if (
			JSON.stringify( [ ...src ].sort() ) !==
			JSON.stringify( [ ...sv.selectedSources ].sort() )
		) {
			return true;
		}
		return false;
	}

	function markDirty(
		n: string,
		st: 'publish' | 'draft',
		s: FeedSettings,
		src: number[],
		ex: Record< string, unknown > = extras
	) {
		const d = computeDirty( n, st, s, src, ex );
		setDirty( d );
		onDirtyChange?.( d );
	}

	// ── Wrap setters to trigger dirty tracking ────────────────────────────────
	function changeName( v: string ) {
		setName( v );
		markDirty( v, status, settings, selectedSources );
	}

	function setSetting< K extends keyof FeedSettings >(
		key: K,
		val: FeedSettings[ K ]
	) {
		const next = { ...settings, [ key ]: val };
		setSettings( next );
		markDirty( name, status, next, selectedSources );
	}

	function applyTemplate( partial: Partial< FeedSettings > ) {
		const next = { ...settings, ...partial };
		setSettings( next );
		markDirty( name, status, next, selectedSources );
	}

	/**
	 * Sets the feed's one account (clicking the selected one keeps it).
	 * @param id
	 */
	function selectSource( id: number ) {
		if ( selectedSources.length === 1 && selectedSources[ 0 ] === id ) {
			return;
		}
		const next = [ id ];
		setSelectedSources( next );
		setPublishError( false );
		markDirty( name, status, settings, next );
	}

	// ── Add-on editor state ─────────────────────────────────────────────────
	function setExtra( key: string, value: unknown ) {
		const next = { ...extras, [ key ]: value };
		setExtras( next );
		markDirty( name, status, settings, selectedSources, next );
	}

	function handlePreviewMessage( data: unknown ) {
		for ( const extra of editorExtras() ) {
			extra.onPreviewMessage?.( data, extras[ extra.key ], ( v ) =>
				setExtra( extra.key, v )
			);
		}
	}

	// ── Preview ───────────────────────────────────────────────────────────────
	const [ previewHtml, setPreviewHtml ] = useState< string | null >( null );
	// Bumped after each quiet refresh while images are pending (re-arms it
	// even when the HTML did not change).
	const [ pendingTick, setPendingTick ] = useState( 0 );
	const [ previewLoading, setPreviewLoading ] = useState( false );
	const previewTimer = useRef< ReturnType< typeof setTimeout > | null >(
		null
	);

	const previewMut = useMutation( {
		mutationFn: ( params: {
			settings: Partial< FeedSettings >;
			source_id: number;
			feed_id?: number;
			[ key: string ]: unknown;
		} ) => getPreview( params ),
		onMutate: () => setPreviewLoading( true ),
		onSuccess: ( data ) => {
			setPreviewHtml( data.html );
			setPreviewLoading( false );
		},
		onError: () => setPreviewLoading( false ),
	} );

	const schedulePreview = useCallback(
		(
			s: FeedSettings,
			srcIds: number[],
			fId: number | null,
			ex: Record< string, unknown > = {}
		) => {
			if ( previewTimer.current ) {
				clearTimeout( previewTimer.current );
			}
			if ( srcIds.length === 0 ) {
				return;
			}
			previewTimer.current = setTimeout( () => {
				previewMut.mutate( {
					...ex,
					settings: s,
					source_id: srcIds[ 0 ],
					feed_id: fId ?? undefined,
				} );
			}, 300 );
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[]
	);

	// ── Data fetching ─────────────────────────────────────────────────────────
	const { data: existingFeed, isLoading: feedLoading } = useQuery( {
		// Loads the feed the editor was opened with. A draft saved from a new
		// feed already has its state here, so it is not re-fetched.
		queryKey: [ 'feed', initialFeedId ],
		queryFn: () => getFeed( initialFeedId! ),
		enabled: initialFeedId !== null,
	} );

	const deleteMut = useMutation( {
		mutationFn: () => deleteFeed( feedId! ),
		onSuccess: () => {
			qc.invalidateQueries( { queryKey: [ 'feeds' ] } );
			qc.invalidateQueries( { queryKey: [ 'dashboard' ] } );
			qc.removeQueries( { queryKey: [ 'feed', feedId ] } );
			addToast(
				sprintf(
					/* translators: %s: feed name */
					__( '"%s" deleted', 'feednetic' ),
					feedDisplayName( name || existingFeed?.name )
				),
				'success'
			);
			// Nothing left to save: leave without the unsaved-changes guard.
			onDirtyChange?.( false );
			onBack();
		},
		onError: ( err: Error ) => {
			setShowDelete( false );
			addToast( err.message, 'error' );
		},
	} );

	const { data: sources = [] } = useQuery( {
		queryKey: [ 'sources' ],
		queryFn: getSources,
	} );

	useEffect( () => {
		if ( existingFeed ) {
			const merged: FeedSettings = resolveTemplate( {
				...defaultSettings(),
				...existingFeed.settings,
			} );
			const loadedExtras = defaultExtras();
			for ( const extra of editorExtras() ) {
				const raw = (
					existingFeed as unknown as Record< string, unknown >
				 )[ extra.key ];
				if ( raw !== undefined ) {
					loadedExtras[ extra.key ] = raw;
				}
			}
			const srcIds = existingFeed.source_id
				? [ existingFeed.source_id ]
				: [];

			setName( existingFeed.name );
			setStatus( existingFeed.status );
			setSettings( merged );
			setSelectedSources( srcIds );
			setExtras( loadedExtras );

			savedRef.current = {
				name: existingFeed.name,
				status: existingFeed.status,
				settings: merged,
				selectedSources: srcIds,
				extras: loadedExtras,
			};
			setDirty( false );
			onDirtyChange?.( false );

			schedulePreview( merged, srcIds, feedId, loadedExtras );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ existingFeed ] );

	// Full preview re-render (debounced 300 ms in schedulePreview): a data
	// setting, the account or an add-on extra changed.
	const prevPreviewFingerprintRef = useRef( '' );
	useEffect( () => {
		// Only data settings re-render on the server; style settings and the
		// device are applied in the preview on the client.
		const fp = JSON.stringify( {
			s: dataSettings( settings ),
			src: selectedSources,
			ex: extras,
		} );
		if ( fp !== prevPreviewFingerprintRef.current ) {
			prevPreviewFingerprintRef.current = fp;
			schedulePreview( settings, selectedSources, feedId, extras );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ settings, selectedSources, extras ] );

	// A post whose image is still downloading shows a loading tile in the
	// preview: re-render it quietly every 10 s (no loading overlay) until no
	// tile is pending any more.
	useEffect( () => {
		if ( ! previewHtml?.includes( 'data-feednetic-pending' ) ) {
			return;
		}
		const sourceId = selectedSources[ 0 ];
		if ( ! sourceId ) {
			return;
		}
		let cancelled = false;
		const timer = window.setTimeout( () => {
			getPreview( {
				...extras,
				settings,
				source_id: sourceId,
				feed_id: feedId ?? undefined,
			} )
				.then( ( data ) => {
					if ( ! cancelled ) {
						setPreviewHtml( data.html );
					}
				} )
				.catch( () => {
					// Network hiccup: the next round tries again.
				} )
				.finally( () => {
					if ( ! cancelled ) {
						setPendingTick( ( t ) => t + 1 );
					}
				} );
		}, 10_000 );
		return () => {
			cancelled = true;
			window.clearTimeout( timer );
		};
	}, [
		previewHtml,
		pendingTick,
		settings,
		selectedSources,
		feedId,
		extras,
	] );

	// ── Tab from URL ──────────────────────────────────────────────────────────
	useEffect( () => {
		const params = new URLSearchParams( window.location.search );
		const tab = params.get( 'tab' );
		if ( tab === 'content' || tab === 'layout' || tab === 'style' ) {
			setActiveTab( tab );
		}
	}, [] );

	function switchTab( tab: Tab ) {
		setActiveTab( tab );
		const url = new URL( window.location.href );
		url.searchParams.set( 'tab', tab );
		window.history.replaceState( {}, '', url.toString() );
	}

	// ── Save ──────────────────────────────────────────────────────────────────
	const [ isSaving, setIsSaving ] = useState( false );
	const [ saveError, setSaveError ] = useState< string | null >( null );

	async function save( statusOverride?: 'publish' | 'draft' ) {
		const saveStatus = statusOverride ?? status;

		if ( saveStatus === 'publish' && selectedSources.length === 0 ) {
			setPublishError( true );
			setActiveTab( 'content' );
			return;
		}

		setIsSaving( true );
		setSaveError( null );
		const wasPublished = savedRef.current.status === 'publish';

		const payload = {
			...extras,
			name,
			status: saveStatus,
			settings,
			source_id: selectedSources[ 0 ] ?? 0,
		};

		try {
			const saved = isNew
				? await createFeed( payload )
				: await updateFeed( feedId!, payload );

			const mergedSettings: FeedSettings = {
				...defaultSettings(),
				...saved.settings,
			};
			const savedSrcIds = saved.source_id
				? [ saved.source_id ]
				: selectedSources;

			// The server stores a default name for an empty one: show it.
			setName( saved.name );
			savedRef.current = {
				name: saved.name,
				status: saved.status,
				settings: mergedSettings,
				selectedSources: savedSrcIds,
				extras,
			};

			// Sync status state when an override was applied (e.g. Publish clicked).
			setStatus( saved.status as 'publish' | 'draft' );
			setDirty( false );
			onDirtyChange?.( false );
			setSaveError( null );
			qc.invalidateQueries( { queryKey: [ 'feeds' ] } );

			if ( saved.status === 'publish' && wasPublished ) {
				// Update of a published feed: stay in the editor.
				addToast( __( 'Feed updated', 'feednetic' ), 'success' );
			} else if ( saved.status === 'publish' ) {
				// First Publish (draft → published): back to the Feeds list
				// with a toast that offers the shortcode (the editor is gone by
				// the time it is clicked, so it copies directly).
				const shortcode = `[feednetic id="${ saved.id }"]`;
				addToast(
					__( 'Feed published', 'feednetic' ),
					'success',
					{
						label: __( 'Copy shortcode', 'feednetic' ),
						onClick: () => {
							(
								navigator.clipboard?.writeText( shortcode ) ??
								Promise.reject( new Error( 'no clipboard' ) )
							)
								.then( () =>
									addToast(
										__( 'Shortcode copied', 'feednetic' ),
										'success'
									)
								)
								.catch( () => addToast( shortcode, 'info' ) );
						},
					},
					8000
				);
				onBack();
			} else if ( isNew ) {
				// Save draft on a new feed: stay in the editor as the saved
				// feed (header, shortcode, CSS class hint), keep the tab, and
				// put its id in the URL without reloading.
				setFeedId( saved.id );
				const url = new URL( window.location.href );
				url.searchParams.set( 'view', 'feed' );
				url.searchParams.set( 'id', String( saved.id ) );
				url.searchParams.set( 'tab', activeTab );
				window.history.replaceState( {}, '', url.toString() );
			}
		} catch ( err ) {
			setSaveError( ( err as Error ).message );
		} finally {
			setIsSaving( false );
		}
	}

	// ── Keyboard shortcut ─────────────────────────────────────────────────────
	useEffect( () => {
		function onKey( e: KeyboardEvent ) {
			if ( ( e.metaKey || e.ctrlKey ) && e.key === 's' ) {
				e.preventDefault();
				if ( dirty && ! isSaving ) {
					save();
				}
			}
		}
		window.addEventListener( 'keydown', onKey );
		return () => window.removeEventListener( 'keydown', onKey );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ dirty, isSaving, name, status, settings, selectedSources ] );

	// ── Overflow menu close-on-outside-click ─────────────────────────────────
	useEffect( () => {
		if ( ! showOverflow ) {
			return;
		}
		function handler( e: MouseEvent ) {
			if (
				overflowRef.current &&
				! overflowRef.current.contains( e.target as Node )
			) {
				setShowOverflow( false );
			}
		}
		document.addEventListener( 'mousedown', handler );
		return () => document.removeEventListener( 'mousedown', handler );
	}, [ showOverflow ] );

	// ── Before-unload ─────────────────────────────────────────────────────────
	useEffect( () => {
		function onBeforeUnload( e: BeforeUnloadEvent ) {
			if ( dirty ) {
				e.preventDefault();
				e.returnValue = '';
			}
		}
		window.addEventListener( 'beforeunload', onBeforeUnload );
		return () =>
			window.removeEventListener( 'beforeunload', onBeforeUnload );
	}, [ dirty ] );

	const panelProps: EditorPanelProps = {
		feedId,
		settings,
		onSetting: ( key, value ) =>
			setSetting(
				key as keyof FeedSettings,
				value as FeedSettings[ keyof FeedSettings ]
			),
		onApplyPartial: ( partial ) =>
			applyTemplate( partial as Partial< FeedSettings > ),
		sources,
		selectedSources,
		extras,
		setExtra,
	};

	// ── Render ────────────────────────────────────────────────────────────────
	if ( initialFeedId !== null && feedLoading ) {
		// The editor's own frame (toolbar, 320px panel with tabs, preview), so
		// nothing moves when the feed arrives.
		return (
			<Fragment>
				<div className="fn-editor-toolbar" aria-busy="true">
					<Skeleton width={ 220 } height={ 18 } />
					<Skeleton width={ 180 } height={ 32 } radius={ 6 } />
				</div>
				<div className="fn-editor-body">
					<div className="fn-editor-skeleton-panel">
						<div className="fn-editor-skeleton-tabs">
							<Skeleton width={ 64 } height={ 16 } />
							<Skeleton width={ 56 } height={ 16 } />
							<Skeleton width={ 48 } height={ 16 } />
						</div>
						<div className="fn-skeleton-stack">
							<Skeleton width={ 80 } height={ 14 } />
							{ [ 0, 1, 2 ].map( ( i ) => (
								<Skeleton
									key={ i }
									height={ 44 }
									radius={ 8 }
								/>
							) ) }
							<Skeleton width={ 120 } height={ 14 } />
							<Skeleton height={ 72 } radius={ 8 } />
						</div>
					</div>
					<div className="fn-editor-skeleton-preview">
						<Skeleton width={ 260 } height={ 40 } radius={ 8 } />
						<div className="fn-editor-skeleton-grid">
							{ Array.from( { length: 9 }, ( _, i ) => (
								<Skeleton key={ i } radius={ 6 } />
							) ) }
						</div>
					</div>
				</div>
			</Fragment>
		);
	}

	const frontendCssUrl = window.feednetic_admin.frontendCssUrl;
	let saveLabel = __( 'Saved', 'feednetic' );
	if ( isSaving ) {
		saveLabel = __( 'Saving…', 'feednetic' );
	} else if ( dirty ) {
		saveLabel = __( 'Update', 'feednetic' );
	}

	return (
		<Fragment>
			{ /* ── Editor toolbar ── */ }
			<div className="fn-editor-toolbar">
				<div className="fn-breadcrumb">
					<button
						type="button"
						className="fn-breadcrumb__link"
						onClick={ () => {
							if ( dirty ) {
								setShowLeaveGuard( true );
							} else {
								onBack();
							}
						} }
					>
						{ __( 'Feeds', 'feednetic' ) }
					</button>
					<span className="fn-breadcrumb__sep" aria-hidden="true">
						/
					</span>
					<InlineName value={ name } onChange={ changeName } />
					<StatusPill value={ status } />
				</div>

				<div className="fn-toolbar-actions">
					{ dirty && (
						<span className="fn-unsaved-label">
							{ __( 'Unsaved changes', 'feednetic' ) }
						</span>
					) }
					{ feedId && (
						<CopyButton
							text={ `[feednetic id="${ feedId }"]` }
							label={ __( 'Copy shortcode', 'feednetic' ) }
						/>
					) }

					{ /* Draft feed: Publish (primary) + Save draft (secondary) */ }
					{ status === 'draft' && (
						<>
							<Button
								variant="secondary"
								size="sm"
								onClick={ () => save( 'draft' ) }
								disabled={ isSaving }
							>
								{ isSaving
									? __( 'Saving…', 'feednetic' )
									: __( 'Save draft', 'feednetic' ) }
							</Button>
							<Button
								variant="primary"
								size="sm"
								onClick={ () => save( 'publish' ) }
								disabled={ isSaving }
							>
								{ isSaving
									? __( 'Publishing…', 'feednetic' )
									: __( 'Publish', 'feednetic' ) }
							</Button>
						</>
					) }

					{ /* Published feed: Update (primary, only when dirty) + ⋮ overflow */ }
					{ status === 'publish' && (
						<>
							<Button
								variant={ dirty ? 'primary' : 'secondary' }
								size="sm"
								onClick={ () => save() }
								disabled={ isSaving || ( ! dirty && ! isNew ) }
							>
								{ saveLabel }
							</Button>
						</>
					) }
					{ /* ⋯ More actions (any saved feed). Delete is the last, danger item. */ }
					{ feedId && (
						<div className="fn-overflow-wrap" ref={ overflowRef }>
							<button
								type="button"
								className="fn-overflow-trigger"
								onClick={ () =>
									setShowOverflow( ( v ) => ! v )
								}
								aria-label={ __( 'More actions', 'feednetic' ) }
								aria-haspopup="menu"
								aria-expanded={ showOverflow }
							>
								<MoreHorizontal size={ 16 } />
							</button>
							{ showOverflow && (
								<div className="fn-overflow-menu" role="menu">
									{ status === 'publish' && (
										<button
											type="button"
											role="menuitem"
											className="fn-overflow-item"
											onClick={ () => {
												setShowOverflow( false );
												save( 'draft' );
											} }
										>
											{ __(
												'Switch to draft',
												'feednetic'
											) }
										</button>
									) }
									<button
										type="button"
										role="menuitem"
										className="fn-overflow-item fn-overflow-item--danger"
										onClick={ () => {
											setShowOverflow( false );
											setShowDelete( true );
										} }
									>
										{ __( 'Delete feed', 'feednetic' ) }
									</button>
								</div>
							) }
						</div>
					) }
				</div>
			</div>

			{ saveError && (
				<div className="fn-inline-error fn-editor-error">
					{ saveError }
				</div>
			) }

			{ /* ── Mobile tab switcher (< 1024px) ── */ }
			<div className="fn-editor-mobile-tabs">
				<button
					type="button"
					className={ `fn-editor-mobile-tab${
						mobileSection === 'settings'
							? ' fn-editor-mobile-tab--active'
							: ''
					}` }
					onClick={ () => setMobileSection( 'settings' ) }
				>
					{ __( 'Settings', 'feednetic' ) }
				</button>
				<button
					type="button"
					className={ `fn-editor-mobile-tab${
						mobileSection === 'preview'
							? ' fn-editor-mobile-tab--active'
							: ''
					}` }
					onClick={ () => setMobileSection( 'preview' ) }
				>
					{ __( 'Preview', 'feednetic' ) }
				</button>
			</div>

			{ /* ── Editor body ── */ }
			<div className="fn-editor-body">
				{ /* Panel */ }
				<div
					className={ `fn-editor-panel${
						mobileSection === 'preview'
							? ' fn-editor-panel--hidden'
							: ''
					}` }
				>
					<Tabs
						tabs={ TABS }
						active={ activeTab }
						onChange={ ( t ) => switchTab( t as Tab ) }
					>
						{ activeTab === 'content' && (
							<ContentTab
								sources={ sources }
								selectedSources={ selectedSources }
								onToggle={ selectSource }
								settings={ settings }
								onSetting={ setSetting }
								onConnect={ () => setShowConnect( true ) }
								publishError={ publishError }
								panelProps={ panelProps }
							/>
						) }
						{ activeTab === 'layout' && (
							<LayoutTab
								settings={ settings }
								onSetting={ setSetting }
								device={ device }
								panelProps={ panelProps }
							/>
						) }
						{ activeTab === 'style' && (
							<StyleTab
								feedId={ feedId }
								settings={ settings }
								onSetting={ setSetting }
								onApplyTemplate={ applyTemplate }
								panelProps={ panelProps }
							/>
						) }
					</Tabs>
				</div>

				{ /* Preview canvas */ }
				<PreviewCanvas
					previewHtml={ previewHtml }
					loading={ previewLoading }
					error={ previewMut.isError }
					onRetry={ () =>
						schedulePreview(
							settings,
							selectedSources,
							feedId,
							extras
						)
					}
					device={ device }
					onDevice={ setDevice }
					selectedSources={ selectedSources }
					frontendCssUrl={ frontendCssUrl }
					clientState={ previewClientState( settings ) }
					shape={ {
						layout: settings.layout,
						columns:
							(
								{
									desktop: settings.columns_desktop,
									tablet: settings.columns_tablet,
									mobile: settings.columns_mobile,
								} as Record< Device, number >
							 )[ device ] ?? 3,
						header: !! settings.header_enabled,
						gap: settings.style_gap,
						radius: settings.style_radius,
					} }
					onPreviewMessage={ handlePreviewMessage }
				/>
			</div>

			{ /* ── Leave guard ── */ }
			{ showDelete && feedId && (
				<ConfirmDialog
					open
					title={ sprintf(
						/* translators: %s: feed name */
						__( 'Delete "%s"?', 'feednetic' ),
						name || existingFeed?.name || ''
					) }
					message={ deleteFeedMessage(
						existingFeed?.placements ?? []
					) }
					confirmLabel={
						deleteMut.isPending
							? __( 'Deleting…', 'feednetic' )
							: __( 'Delete feed', 'feednetic' )
					}
					onConfirm={ () => {
						if ( ! deleteMut.isPending ) {
							deleteMut.mutate();
						}
					} }
					onCancel={ () => setShowDelete( false ) }
				/>
			) }
			{ showLeaveGuard && (
				<ConfirmDialog
					open
					title={ __( 'Leave without saving?', 'feednetic' ) }
					message={ __(
						'Your unsaved changes will be lost.',
						'feednetic'
					) }
					confirmLabel={ __( 'Leave', 'feednetic' ) }
					onConfirm={ () => {
						setShowLeaveGuard( false );
						onDirtyChange?.( false ); // clear App-level dirty ref before nav
						onBack();
					} }
					onCancel={ () => setShowLeaveGuard( false ) }
				/>
			) }

			{ /* ── Connect modal ── */ }
			{ showConnect && (
				<ConnectModal
					onClose={ () => {
						setShowConnect( false );
						qc.invalidateQueries( { queryKey: [ 'sources' ] } );
					} }
				/>
			) }
		</Fragment>
	);
}
