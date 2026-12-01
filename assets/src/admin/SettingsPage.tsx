import { useState, useEffect, useRef, Fragment } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { useQuery, useMutation } from '@tanstack/react-query';
import { getSettings, updateSettings, redownloadAllMedia } from './api';
import type { PluginSettings } from './types';
import { Toggle } from './components/Toggle';
import { Stepper } from './components/Stepper';
import { Select } from './components/Select';
import { Button } from './components/Button';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Skeleton } from './components/Skeleton';
import { useToast } from './components/ToastContext';
import { settingsSections } from './registry';
import { limits } from './limits';

const DEFAULTS: PluginSettings = {
	fetch_interval: 3600,
	max_posts: 200,
	delete_on_uninstall: false,
};

function intervalLabel( seconds: number ): string {
	if ( seconds % 3600 === 0 ) {
		const hours = seconds / 3600;
		return hours === 1
			? __( '1 hour', 'feednetic' )
			: sprintf(
					/* translators: %d: number of hours */
					__( '%d hours', 'feednetic' ),
					hours
				);
	}
	return sprintf(
		/* translators: %d: number of minutes */
		__( '%d minutes', 'feednetic' ),
		Math.round( seconds / 60 )
	);
}

/** Sync interval choices, as allowed by the server (the same for everyone). */
function intervalOptions(): Array< { value: string; label: string } > {
	const allowed = (
		window.feednetic_admin?.fetchIntervals ?? [ 1800, 3600, 10800, 21600 ]
	).map( Number );
	return allowed.map( ( s ) => ( {
		value: String( s ),
		label: intervalLabel( s ),
	} ) );
}

export function SettingsPage() {
	const { addToast } = useToast();

	const { data: remote, isLoading } = useQuery( {
		queryKey: [ 'plugin-settings' ],
		queryFn: getSettings,
	} );

	const [ form, setForm ] = useState< PluginSettings >( DEFAULTS );
	const [ dirty, setDirty ] = useState( false );
	const savedRef = useRef< PluginSettings >( DEFAULTS );

	useEffect( () => {
		if ( remote ) {
			const merged = { ...DEFAULTS, ...remote } as PluginSettings;
			setForm( merged );
			savedRef.current = merged;
			setDirty( false );
		}
	}, [ remote ] );

	function setSetting< K extends keyof PluginSettings >(
		key: K,
		val: PluginSettings[ K ]
	) {
		const next = { ...form, [ key ]: val };
		setForm( next );
		setDirty(
			JSON.stringify( next ) !== JSON.stringify( savedRef.current )
		);
	}

	const [ isSaving, setIsSaving ] = useState( false );

	async function save() {
		if ( isSaving ) {
			return;
		}
		setIsSaving( true );
		try {
			const saved = await updateSettings( form );
			const merged = { ...DEFAULTS, ...saved } as PluginSettings;
			savedRef.current = merged;
			setForm( merged );
			setDirty( false );
			addToast( __( 'Settings saved', 'feednetic' ), 'success' );
		} catch ( err ) {
			addToast( ( err as Error ).message, 'error' );
		} finally {
			setIsSaving( false );
		}
	}

	// Cmd/Ctrl+S shortcut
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
	}, [ dirty, isSaving, form ] );

	// Before-unload guard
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

	// Re-download confirm
	const [ showRedownload, setShowRedownload ] = useState( false );
	const redownloadMut = useMutation( {
		mutationFn: redownloadAllMedia,
		onSuccess: ( data ) => {
			const msg =
				data.enqueued > 0
					? sprintf(
							/* translators: %d: number of images queued */
							__(
								'%d images queued for re-download.',
								'feednetic'
							),
							data.enqueued
						)
					: __( 'No images found to re-download.', 'feednetic' );
			addToast( msg, 'success' );
		},
		onError: ( err ) => addToast( ( err as Error ).message, 'error' ),
	} );

	if ( isLoading ) {
		return (
			<div className="fn-page fn-settings-page">
				<div className="fn-page-header">
					<div>
						<h1 className="fn-page-title">
							{ __( 'Settings', 'feednetic' ) }
						</h1>
						<p className="fn-page-subtitle">
							{ __(
								'How Feednetic syncs and stores your posts.',
								'feednetic'
							) }
						</p>
					</div>
				</div>
				{ /* Same cards and rows as the loaded page: no jump. */ }
				<div className="fn-settings-cards" aria-busy="true">
					{ [ 3, 3, 2 ].map( ( rows, card ) => (
						<div className="fn-settings-card" key={ card }>
							<Skeleton width={ 120 } height={ 18 } />
							<div
								className="fn-skeleton-stack"
								style={ { marginTop: 16 } }
							>
								{ Array.from( { length: rows }, ( _, row ) => (
									<div
										className="fn-skeleton-line"
										key={ row }
									>
										<Skeleton width="45%" height={ 14 } />
										<Skeleton
											width={ 120 }
											height={ 32 }
											radius={ 6 }
										/>
									</div>
								) ) }
							</div>
						</div>
					) ) }
				</div>
			</div>
		);
	}

	let saveLabel = __( 'Saved', 'feednetic' );
	if ( isSaving ) {
		saveLabel = __( 'Saving…', 'feednetic' );
	} else if ( dirty ) {
		saveLabel = __( 'Save', 'feednetic' );
	}

	return (
		<Fragment>
			<div className="fn-page fn-settings-page">
				<div className="fn-page-header">
					<div>
						<h1 className="fn-page-title">
							{ __( 'Settings', 'feednetic' ) }
						</h1>
						<p className="fn-page-subtitle">
							{ __(
								'How Feednetic syncs and stores your posts.',
								'feednetic'
							) }
						</p>
					</div>
				</div>

				<div className="fn-settings-cards">
					{ /* ── Sync ── */ }
					<div className="fn-settings-card">
						<h2 className="fn-settings-card__title">
							{ __( 'Sync', 'feednetic' ) }
						</h2>

						<div className="fn-settings-row">
							<span className="fn-settings-row__label">
								{ __(
									'Check for new posts every',
									'feednetic'
								) }
							</span>
							<Select
								options={ intervalOptions() }
								value={ String( form.fetch_interval ) }
								onChange={ ( v ) =>
									setSetting(
										'fetch_interval',
										parseInt(
											v,
											10
										) as PluginSettings[ 'fetch_interval' ]
									)
								}
							/>
						</div>
						<hr className="fn-settings-divider" />

						<div className="fn-settings-row">
							<div className="fn-settings-row__body">
								<span className="fn-settings-row__label">
									{ __(
										'Posts kept per account',
										'feednetic'
									) }
								</span>
								<span className="fn-settings-row__hint">
									{ __(
										'Older posts are removed automatically.',
										'feednetic'
									) }
								</span>
							</div>
							<Stepper
								value={ form.max_posts }
								min={ 50 }
								max={ 500 }
								step={ 50 }
								onChange={ ( v ) =>
									setSetting( 'max_posts', v )
								}
							/>
						</div>
					</div>

					{ settingsSections().map( ( section ) => {
						const Section = section.component;
						return (
							<Section
								key={ section.id }
								settings={ form as Record< string, unknown > }
								onChange={ ( key, value ) =>
									setSetting(
										key as keyof PluginSettings,
										value as PluginSettings[ keyof PluginSettings ]
									)
								}
							/>
						);
					} ) }

					{ /* ── Data ── */ }
					<div className="fn-settings-card">
						<h2 className="fn-settings-card__title">
							{ __( 'Data', 'feednetic' ) }
						</h2>

						<div className="fn-settings-row">
							<div className="fn-settings-row__body">
								<span className="fn-settings-row__label">
									{ __( 'Re-download images', 'feednetic' ) }
								</span>
								<span className="fn-settings-row__hint">
									{ __(
										'Downloads all post images again. Takes a few minutes.',
										'feednetic'
									) }
								</span>
							</div>
							<Button
								variant="secondary"
								size="sm"
								onClick={ () => setShowRedownload( true ) }
								disabled={ redownloadMut.isPending }
							>
								{ redownloadMut.isPending
									? __( 'Queueing…', 'feednetic' )
									: __( 'Re-download', 'feednetic' ) }
							</Button>
						</div>

						<hr className="fn-settings-divider" />

						<div className="fn-settings-row">
							<div className="fn-settings-row__body">
								<span className="fn-settings-row__label">
									{ __(
										'Delete all data when the plugin is deleted',
										'feednetic'
									) }
								</span>
								<span className="fn-settings-danger-hint">
									{ __(
										"Removes accounts, feeds, posts and images. This can't be undone.",
										'feednetic'
									) }
								</span>
							</div>
							<Toggle
								checked={ form.delete_on_uninstall }
								onChange={ ( v ) =>
									setSetting( 'delete_on_uninstall', v )
								}
								label=""
							/>
						</div>
					</div>

					{ /* Localized as "1" / "" — empty means an add-on hid it. */ }
					{ !! ( window.feednetic_admin?.showProCard ?? true ) && (
						<ProCard />
					) }

					{ /* ── Sticky save bar (footer of the settings column) ── */ }
					<div
						className={ `fn-settings-save-bar${
							dirty ? ' fn-settings-save-bar--dirty' : ''
						}` }
						role="region"
						aria-label={ __( 'Save settings', 'feednetic' ) }
					>
						<span className="fn-unsaved-label" aria-live="polite">
							{ dirty
								? __( 'Unsaved changes', 'feednetic' )
								: __( 'All changes saved', 'feednetic' ) }
						</span>
						<Button
							variant={ dirty ? 'primary' : 'secondary' }
							size="sm"
							onClick={ save }
							disabled={ isSaving || ! dirty }
						>
							{ saveLabel }
						</Button>
					</div>
				</div>
			</div>

			{ /* Re-download confirm dialog */ }
			{ showRedownload && (
				<ConfirmDialog
					open
					title={ __( 'Re-download all images?', 'feednetic' ) }
					message={ __(
						'All locally cached images will be queued for re-download. This may take a few minutes.',
						'feednetic'
					) }
					confirmLabel={ __( 'Re-download', 'feednetic' ) }
					onConfirm={ () => {
						setShowRedownload( false );
						redownloadMut.mutate();
					} }
					onCancel={ () => setShowRedownload( false ) }
				/>
			) }
		</Fragment>
	);
}

/**
 * The single "Feednetic Pro" info card. Shown only on this Settings screen;
 * an add-on can hide it through the feednetic/admin/show_pro_card filter.
 */
function ProCard() {
	return (
		<div className="fn-settings-card fn-pro-card">
			<h2 className="fn-settings-card__title">
				{ __( 'Feednetic Pro', 'feednetic' ) }
			</h2>
			<p className="fn-settings-row__hint">
				{ __(
					'Adds several accounts in one feed, all presets, hide & pin posts, keyword and hashtag filters, shoppable links, likes and comments on hover and AJAX loading.',
					'feednetic'
				) }
			</p>
			<p className="fn-pro-card__link">
				<a
					href={ limits().proUrl }
					target="_blank"
					rel="noopener noreferrer"
				>
					{ __( 'Learn about Feednetic Pro', 'feednetic' ) }
				</a>
			</p>
		</div>
	);
}
