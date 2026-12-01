/**
 * Dashboard "Needs attention" panel.
 *
 * Alerts of the same type share one row ("3 feeds are published but not on any
 * page yet"); the row expands to list each item with its own action. Rows are
 * ordered errors → warnings → info. The panel shows at most three rows and an
 * expanded row at most three items, each with a "Show N more" toggle. Info
 * alerts have a dismiss (×) button; errors and warnings disappear only when fixed.
 */
import { useId, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { AlertCircle, AlertTriangle, ChevronDown, Info, X } from 'lucide-react';
import { Button, CopyButton, IconButton } from './components';
import {
	ATTENTION_VISIBLE,
	groupAttention,
	topSeverity,
	type AttentionGroup,
} from './attentionGroups';
import { sourceStatus } from './sourceStatus';
import { feedDisplayName } from './feedName';
import type { AttentionItem, AttentionSeverity } from './types';

export interface AttentionProps {
	items: AttentionItem[];
	retrying: boolean;
	onReconnect: ( network: string, sourceId?: number ) => void;
	onRetry: () => void;
	/** "Retry now" for an account whose sync failed (Sync issue). */
	onRetrySource: ( sourceId: number ) => void;
	retryingSource: boolean;
	onEditFeed: ( feedId: number ) => void;
	onDismiss: ( keys: string[] ) => void;
}

function shortcodeFor( feedId: number ): string {
	return `[feednetic id="${ feedId }"]`;
}

export function Attention( props: AttentionProps ) {
	const { items, onDismiss } = props;
	const [ showAll, setShowAll ] = useState( false );
	const sectionRef = useRef< HTMLElement >( null );
	const listId = useId();

	const groups = groupAttention( items );
	if ( groups.length === 0 ) {
		return null;
	}

	const visible = showAll ? groups : groups.slice( 0, ATTENTION_VISIBLE );
	const hidden = groups.length - ATTENTION_VISIBLE;
	const severity = topSeverity( groups ) ?? 'info';

	// Dismissing removes the focused button; keep keyboard focus in the panel.
	const dismiss = ( keys: string[] ) => {
		onDismiss( keys );
		window.requestAnimationFrame( () => {
			const target =
				sectionRef.current ??
				document.querySelector< HTMLElement >(
					'.fn-dash .fn-page-title'
				);
			if ( target ) {
				if ( ! target.hasAttribute( 'tabindex' ) ) {
					target.setAttribute( 'tabindex', '-1' );
				}
				target.focus();
			}
		} );
	};

	return (
		<section
			ref={ sectionRef }
			tabIndex={ -1 }
			className={ `fn-attention fn-attention--${ severity }` }
			aria-label={ __( 'Needs attention', 'feednetic' ) }
		>
			<ul className="fn-attention__list" id={ listId }>
				{ visible.map( ( group ) => (
					<GroupRow
						key={ group.type }
						group={ group }
						{ ...props }
						onDismiss={ dismiss }
					/>
				) ) }
			</ul>
			{ hidden > 0 && (
				<button
					type="button"
					className="fn-link fn-link--button fn-attention__more"
					aria-expanded={ showAll }
					aria-controls={ listId }
					onClick={ () => setShowAll( ( v ) => ! v ) }
				>
					{ showAll
						? __( 'Show less', 'feednetic' )
						: sprintf(
								/* translators: %d: number of hidden rows */
								__( 'Show %d more', 'feednetic' ),
								hidden
							) }
				</button>
			) }
		</section>
	);
}

// ── One row (one alert type) ──────────────────────────────────────────────────

type GroupRowProps = AttentionProps & { group: AttentionGroup };

function GroupRow( props: GroupRowProps ) {
	const { group, onDismiss } = props;
	const [ open, setOpen ] = useState( false );
	const [ showAllItems, setShowAllItems ] = useState( false );
	const itemsId = useId();
	const textId = useId();

	if ( group.items.length === 1 ) {
		const item = group.items[ 0 ];
		return (
			<li
				className="fn-attention__row"
				data-type={ group.type }
				data-severity={ group.severity }
			>
				<div className="fn-attention__main">
					<SeverityIcon severity={ group.severity } />
					<span className="fn-attention__text">
						{ attentionMessage( item ) }
					</span>
					<span className="fn-attention__action">
						<ItemAction item={ item } { ...props } />
						{ item.dismissible && (
							<DismissButton
								label={ sprintf(
									/* translators: %s: alert text */
									__( 'Dismiss: %s', 'feednetic' ),
									attentionMessage( item )
								) }
								onClick={ () => onDismiss( [ item.key ] ) }
							/>
						) }
					</span>
				</div>
			</li>
		);
	}

	const shownItems = showAllItems
		? group.items
		: group.items.slice( 0, ATTENTION_VISIBLE );
	const hiddenItems = group.items.length - ATTENTION_VISIBLE;

	return (
		<li
			className={ `fn-attention__row fn-attention__row--group${
				open ? ' is-open' : ''
			}` }
			data-type={ group.type }
			data-severity={ group.severity }
		>
			<div className="fn-attention__main">
				<SeverityIcon severity={ group.severity } />
				<span className="fn-attention__text" id={ textId }>
					{ groupMessage( group ) }
				</span>
				<span className="fn-attention__action">
					<button
						type="button"
						className="fn-link fn-link--button fn-attention__toggle"
						aria-expanded={ open }
						aria-controls={ itemsId }
						aria-describedby={ textId }
						onClick={ () => setOpen( ( v ) => ! v ) }
					>
						{ open
							? __( 'Hide', 'feednetic' )
							: __( 'Show', 'feednetic' ) }
						<ChevronDown
							size={ 14 }
							aria-hidden="true"
							className="fn-attention__chevron"
						/>
					</button>
					{ group.dismissible && (
						<DismissButton
							label={ sprintf(
								/* translators: %s: alert text */
								__( 'Dismiss all: %s', 'feednetic' ),
								groupMessage( group )
							) }
							onClick={ () =>
								onDismiss( group.items.map( ( i ) => i.key ) )
							}
						/>
					) }
				</span>
			</div>
			<div id={ itemsId } hidden={ ! open }>
				{ open && (
					<>
						<ul className="fn-attention__items">
							{ shownItems.map( ( item ) => (
								<li
									key={ item.key }
									className="fn-attention__item"
								>
									<span className="fn-attention__text">
										{ attentionMessage( item ) }
									</span>
									<span className="fn-attention__action">
										<ItemAction
											item={ item }
											{ ...props }
										/>
										{ item.dismissible && (
											<DismissButton
												label={ sprintf(
													/* translators: %s: alert text */
													__(
														'Dismiss: %s',
														'feednetic'
													),
													attentionMessage( item )
												) }
												onClick={ () =>
													onDismiss( [ item.key ] )
												}
											/>
										) }
									</span>
								</li>
							) ) }
						</ul>
						{ hiddenItems > 0 && (
							<button
								type="button"
								className="fn-link fn-link--button fn-attention__more fn-attention__more--items"
								aria-expanded={ showAllItems }
								onClick={ () =>
									setShowAllItems( ( v ) => ! v )
								}
							>
								{ showAllItems
									? __( 'Show less', 'feednetic' )
									: sprintf(
											/* translators: %d: number of hidden items */
											__( 'Show %d more', 'feednetic' ),
											hiddenItems
										) }
							</button>
						) }
					</>
				) }
			</div>
		</li>
	);
}

// ── Pieces ────────────────────────────────────────────────────────────────────

function SeverityIcon( { severity }: { severity: AttentionSeverity } ) {
	const icons = { error: AlertCircle, warning: AlertTriangle, info: Info };
	const Icon = icons[ severity ];
	return (
		<Icon
			size={ 18 }
			className={ `fn-attention__icon fn-attention__icon--${ severity }` }
			aria-hidden="true"
		/>
	);
}

function DismissButton( {
	label,
	onClick,
}: {
	label: string;
	onClick: () => void;
} ) {
	return (
		<IconButton
			label={ label }
			size="sm"
			className="fn-attention__dismiss"
			onClick={ onClick }
		>
			<X size={ 16 } aria-hidden="true" />
		</IconButton>
	);
}

function ItemAction( {
	item,
	retrying,
	onReconnect,
	onRetry,
	onRetrySource,
	retryingSource,
	onEditFeed,
}: AttentionProps & { item: AttentionItem } ) {
	switch ( item.type ) {
		case 'source_expired':
		case 'source_sync_issue': {
			// Action comes from the shared account status mapping.
			const view = sourceStatus( {
				ui_status:
					item.type === 'source_expired' ? 'expired' : 'sync_issue',
			} );
			return view.action === 'retry' ? (
				<Button
					variant="secondary"
					size="sm"
					onClick={ () => onRetrySource( item.source_id ) }
					disabled={ retryingSource }
				>
					{ view.actionLabel }
				</Button>
			) : (
				<Button
					variant="primary"
					size="sm"
					onClick={ () =>
						onReconnect( item.network, item.source_id ?? undefined )
					}
				>
					{ view.actionLabel }
				</Button>
			);
		}
		case 'token_expiring':
			return (
				<LinkButton
					onClick={ () =>
						onReconnect( item.network, item.source_id ?? undefined )
					}
				>
					{ __( 'Reconnect', 'feednetic' ) }
				</LinkButton>
			);
		case 'media_failed':
			return (
				<LinkButton onClick={ onRetry } disabled={ retrying }>
					{ __( 'Retry', 'feednetic' ) }
				</LinkButton>
			);
		case 'feed_not_placed':
			return (
				<CopyButton
					variant="link"
					hideIdleIcon
					text={ shortcodeFor( item.feed_id ) }
					label={ __( 'Copy shortcode', 'feednetic' ) }
				/>
			);
		case 'feed_empty':
			return (
				<LinkButton onClick={ () => onEditFeed( item.feed_id ) }>
					{ __( 'Edit feed', 'feednetic' ) }
				</LinkButton>
			);
	}
}

function LinkButton( {
	onClick,
	disabled,
	children,
}: {
	onClick: () => void;
	disabled?: boolean;
	children: React.ReactNode;
} ) {
	return (
		<button
			type="button"
			className="fn-link fn-link--button"
			onClick={ onClick }
			disabled={ disabled }
		>
			{ children }
		</button>
	);
}

// ── Messages ──────────────────────────────────────────────────────────────────

function groupMessage( group: AttentionGroup ): string {
	const n = group.items.length;
	switch ( group.type ) {
		case 'source_expired':
			return sprintf(
				/* translators: %d: number of accounts */
				_n(
					'%d account is disconnected. Feeds using it stopped updating.',
					'%d accounts are disconnected. Feeds using them stopped updating.',
					n,
					'feednetic'
				),
				n
			);
		case 'source_sync_issue':
			return sprintf(
				/* translators: %d: number of accounts */
				_n(
					"%d account couldn't sync. Feeds using it stopped updating.",
					"%d accounts couldn't sync. Feeds using them stopped updating.",
					n,
					'feednetic'
				),
				n
			);
		case 'token_expiring':
			return sprintf(
				/* translators: %d: number of accounts */
				_n(
					'Access for %d account expires within 7 days.',
					'Access for %d accounts expires within 7 days.',
					n,
					'feednetic'
				),
				n
			);
		case 'feed_not_placed':
			return sprintf(
				/* translators: %d: number of feeds */
				_n(
					'%d feed is published but not on any page yet.',
					'%d feeds are published but not on any page yet.',
					n,
					'feednetic'
				),
				n
			);
		case 'feed_empty':
			return sprintf(
				/* translators: %d: number of feeds */
				_n(
					'%d feed has no posts to show.',
					'%d feeds have no posts to show.',
					n,
					'feednetic'
				),
				n
			);
		case 'media_failed':
			return attentionMessage( group.items[ 0 ] );
	}
}

export function attentionMessage( item: AttentionItem ): string {
	switch ( item.type ) {
		case 'source_expired':
			return sprintf(
				/* translators: %s: account name */
				__(
					'%s is disconnected: access expired or was removed. Feeds using it stopped updating.',
					'feednetic'
				),
				item.name
			);
		case 'source_sync_issue':
			return sprintf(
				/* translators: %s: account name */
				__(
					"%s couldn't sync. Feeds using it stopped updating.",
					'feednetic'
				),
				item.name
			);
		case 'token_expiring':
			return sprintf(
				/* translators: 1: account name, 2: number of days */
				_n(
					'%1$s access expires in %2$d day.',
					'%1$s access expires in %2$d days.',
					item.days_left,
					'feednetic'
				),
				item.name,
				item.days_left
			);
		case 'media_failed':
			return sprintf(
				/* translators: %d: number of images */
				_n(
					"%d image couldn't be processed.",
					"%d images couldn't be processed.",
					item.count,
					'feednetic'
				),
				item.count
			);
		case 'feed_not_placed':
			return sprintf(
				/* translators: %s: feed name */
				__( '%s is published but not on any page yet.', 'feednetic' ),
				feedDisplayName( item.name )
			);
		case 'feed_empty':
			return sprintf(
				/* translators: %s: feed name */
				__( '%s has no posts to show.', 'feednetic' ),
				feedDisplayName( item.name )
			);
	}
}
