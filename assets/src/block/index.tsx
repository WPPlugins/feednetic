import { registerBlockType } from '@wordpress/blocks';
import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	Placeholder,
	Spinner,
	Notice,
	Button,
	ExternalLink,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import ServerSideRender from '@wordpress/server-side-render';
import { useState, useEffect } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import metadata from './block.json';
import { feedDisplayName } from '../admin/feedName';

// ── Feednetic brand icon ─────────────────────────────────────────────────────

const FeedneticIcon = (
	<svg
		viewBox="0 0 100 100"
		xmlns="http://www.w3.org/2000/svg"
		aria-hidden="true"
	>
		<path
			fill="#F1592A"
			d="M68 8 H43 A31 31 0 0 0 12 39 V86 A6 6 0 0 0 18 92 H28 A6 6 0 0 0 34 86 V70 H68 V48 H43 A9 9 0 0 1 43 30 H68 Z"
		/>
		<rect x="71" y="8" width="17" height="22" rx="4" fill="#F1592A" />
		<rect x="71" y="48" width="17" height="22" rx="4" fill="#F1592A" />
	</svg>
);

// ── Types ────────────────────────────────────────────────────────────────────

interface FeedPickerItem {
	id: number;
	name: string;
	status: 'publish' | 'draft';
}

interface BlockAttributes {
	feedId: number;
}

declare const feedneticBlock: { adminUrl: string } | undefined;

// ── Feed list hook ───────────────────────────────────────────────────────────

function useFeedsList() {
	const [ feeds, setFeeds ] = useState< FeedPickerItem[] >( [] );
	const [ isLoading, setIsLoading ] = useState( true );
	const [ error, setError ] = useState< string | null >( null );

	useEffect( () => {
		apiFetch< FeedPickerItem[] >( { path: '/feednetic/v1/feeds/picker' } )
			.then( ( data ) => {
				setFeeds( data );
				setIsLoading( false );
			} )
			.catch( ( err: { message?: string } ) => {
				setError(
					err.message ?? __( 'Could not load feeds.', 'feednetic' )
				);
				setIsLoading( false );
			} );
	}, [] );

	return { feeds, isLoading, error };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function adminUrl( suffix: string = '' ): string {
	const base =
		( typeof feedneticBlock !== 'undefined' && feedneticBlock.adminUrl ) ||
		'admin.php?page=feednetic';
	return suffix ? base + suffix : base;
}

// ── Edit component ───────────────────────────────────────────────────────────

function Edit( {
	attributes,
	setAttributes,
}: {
	attributes: BlockAttributes;
	setAttributes: ( a: Partial< BlockAttributes > ) => void;
} ) {
	const { feedId } = attributes;
	const { feeds, isLoading, error } = useFeedsList();
	const blockProps = useBlockProps();

	// ── Loading ──────────────────────────────────────────────────────────────
	if ( isLoading ) {
		return (
			<div { ...blockProps }>
				<Placeholder
					icon={ FeedneticIcon }
					label={ __( 'Feednetic Feed', 'feednetic' ) }
				>
					<Spinner />
				</Placeholder>
			</div>
		);
	}

	// ── Error ────────────────────────────────────────────────────────────────
	if ( error ) {
		return (
			<div { ...blockProps }>
				<Notice status="error" isDismissible={ false }>
					{ error }
				</Notice>
			</div>
		);
	}

	// ── No feeds exist yet ───────────────────────────────────────────────────
	if ( feeds.length === 0 ) {
		return (
			<div { ...blockProps }>
				<Placeholder
					icon={ FeedneticIcon }
					label={ __( 'Feednetic Feed', 'feednetic' ) }
					instructions={ __(
						'No feeds found. Create one first.',
						'feednetic'
					) }
				>
					<ExternalLink href={ adminUrl( '&view=feeds' ) }>
						{ __( 'Create a new feed', 'feednetic' ) }
					</ExternalLink>
				</Placeholder>
			</div>
		);
	}

	// ── Build select options (publish + draft) ───────────────────────────────
	const options = [
		{ value: '0', label: __( '— Choose a feed —', 'feednetic' ) },
		...feeds.map( ( f ) => ( {
			value: String( f.id ),
			label:
				f.status === 'draft'
					? feedDisplayName( f.name ) +
						' (' +
						__( 'Draft', 'feednetic' ) +
						')'
					: feedDisplayName( f.name ),
		} ) ),
	];

	const selectedFeed = feeds.find( ( f ) => f.id === feedId ) ?? null;
	const isDraft = selectedFeed?.status === 'draft';

	// ── Inspector controls ───────────────────────────────────────────────────
	const inspector = (
		<InspectorControls>
			<PanelBody title={ __( 'Feed', 'feednetic' ) }>
				<SelectControl
					label={ __( 'Feed', 'feednetic' ) }
					value={ String( feedId ) }
					options={ options }
					onChange={ ( val ) =>
						setAttributes( { feedId: parseInt( val, 10 ) || 0 } )
					}
				/>
				{ feedId > 0 && (
					<Button
						variant="secondary"
						href={ adminUrl( '&view=feeds&edit=' + feedId ) }
						target="_blank"
						rel="noreferrer"
						style={ { marginTop: 8 } }
					>
						{ __( 'Edit feed', 'feednetic' ) } ↗
					</Button>
				) }
			</PanelBody>
		</InspectorControls>
	);

	// ── No feed selected yet — show placeholder with picker ──────────────────
	if ( feedId === 0 ) {
		return (
			<>
				{ inspector }
				<div { ...blockProps }>
					<Placeholder
						icon={ FeedneticIcon }
						label={ __( 'Feednetic Feed', 'feednetic' ) }
						instructions={ __(
							'Choose a feed to display.',
							'feednetic'
						) }
					>
						<SelectControl
							value={ String( feedId ) }
							options={ options }
							onChange={ ( val ) =>
								setAttributes( {
									feedId: parseInt( val, 10 ) || 0,
								} )
							}
						/>
						<ExternalLink
							href={ adminUrl( '&view=feeds' ) }
							style={ { marginTop: 8, display: 'inline-block' } }
						>
							{ __( 'Create a new feed', 'feednetic' ) }
						</ExternalLink>
					</Placeholder>
				</div>
			</>
		);
	}

	// ── Feed selected — live server-side preview ──────────────────────────────
	return (
		<>
			{ inspector }
			<div { ...blockProps }>
				{ /*
				 * Wrap the rendered feed in a relative container and place a
				 * transparent overlay on top. The overlay intercepts clicks so
				 * links and buttons inside the feed HTML don't fire, while the
				 * outer blockProps div remains fully clickable for block selection.
				 * This mirrors how core/embed handles its preview.
				 */ }
				<div style={ { position: 'relative' } }>
					<ServerSideRender
						block="feednetic/feed"
						attributes={ attributes }
					/>
					<div
						style={ { position: 'absolute', inset: 0, zIndex: 1 } }
						aria-hidden="true"
					/>
				</div>
				{ isDraft && (
					<Notice
						status="warning"
						isDismissible={ false }
						style={ { marginTop: 8 } }
					>
						{ __(
							'This Feednetic feed is a draft. Publish it to show it here.',
							'feednetic'
						) }
					</Notice>
				) }
			</div>
		</>
	);
}

// ── Register ─────────────────────────────────────────────────────────────────

registerBlockType( metadata.name as 'feednetic/feed', {
	icon: FeedneticIcon,
	edit: Edit,
	save: () => null,
} );
