import { useState, useEffect, useRef, createPortal } from '@wordpress/element';
import { MoreHorizontal } from 'lucide-react';
import { __ } from '@wordpress/i18n';

export interface KebabMenuItem {
	label: string;
	onClick: () => void;
	danger?: boolean;
	icon?: React.ReactNode;
}

interface KebabMenuProps {
	items: KebabMenuItem[];
	label?: string;
}

interface Anchor {
	top: number;
	bottom: number;
	right: number;
}

/** Portal inside .feednetic-app so CSS custom properties resolve correctly. */
function getPortalRoot(): Element {
	return document.querySelector( '.feednetic-app' ) ?? document.body;
}

export function KebabMenu( { items, label }: KebabMenuProps ) {
	const [ open, setOpen ] = useState( false );
	const [ anchor, setAnchor ] = useState< Anchor | null >( null );
	const triggerRef = useRef< HTMLButtonElement >( null );
	const menuRef = useRef< HTMLUListElement >( null );

	function openMenu() {
		const rect = triggerRef.current?.getBoundingClientRect();
		if ( ! rect ) {
			return;
		}
		setAnchor( { top: rect.top, bottom: rect.bottom, right: rect.right } );
		setOpen( true );
	}

	function closeMenu( returnFocus = true ) {
		setOpen( false );
		if ( returnFocus ) {
			triggerRef.current?.focus();
		}
	}

	// Auto-focus the first menu item after the portal renders.
	useEffect( () => {
		if ( ! open ) {
			return;
		}
		requestAnimationFrame( () => {
			menuRef.current
				?.querySelector< HTMLElement >( '[role="menuitem"]' )
				?.focus();
		} );
	}, [ open ] );

	// Close on outside pointer-down.
	useEffect( () => {
		if ( ! open ) {
			return;
		}
		function onPointer( e: MouseEvent ) {
			if (
				triggerRef.current?.contains( e.target as Node ) ||
				menuRef.current?.contains( e.target as Node )
			) {
				return;
			}
			closeMenu( false );
		}
		document.addEventListener( 'mousedown', onPointer );
		return () => document.removeEventListener( 'mousedown', onPointer );
	}, [ open ] );

	// Full keyboard navigation: arrows, Home/End, Esc, Tab.
	useEffect( () => {
		if ( ! open ) {
			return;
		}
		function onKey( e: KeyboardEvent ) {
			const menuItems = Array.from(
				menuRef.current?.querySelectorAll< HTMLElement >(
					'[role="menuitem"]'
				) ?? []
			);
			const idx = menuItems.indexOf(
				( menuRef.current?.ownerDocument ?? document )
					.activeElement as HTMLElement
			);

			switch ( e.key ) {
				case 'Escape':
					e.preventDefault();
					closeMenu( true );
					break;
				case 'ArrowDown':
					e.preventDefault();
					menuItems[ ( idx + 1 ) % menuItems.length ]?.focus();
					break;
				case 'ArrowUp':
					e.preventDefault();
					menuItems[
						( idx - 1 + menuItems.length ) % menuItems.length
					]?.focus();
					break;
				case 'Home':
					e.preventDefault();
					menuItems[ 0 ]?.focus();
					break;
				case 'End':
					e.preventDefault();
					menuItems[ menuItems.length - 1 ]?.focus();
					break;
				case 'Tab':
					// Let Tab escape the menu naturally; close without re-focusing trigger.
					closeMenu( false );
					break;
			}
		}
		document.addEventListener( 'keydown', onKey );
		return () => document.removeEventListener( 'keydown', onKey );
	}, [ open ] );

	// Flip upward when there is not enough space below.
	const ITEM_H = 36;
	const SEP_H = 9;
	const PAD = 4; // actual CSS padding-top/bottom
	const hasDanger = items.some( ( i ) => i.danger );
	const menuH =
		items.length * ITEM_H + ( hasDanger ? SEP_H : 0 ) + PAD * 2 + 2; // +2 for border
	const spaceBelow = anchor
		? window.innerHeight - anchor.bottom - 8
		: Infinity;
	const flipUp = spaceBelow < menuH;

	// Build the <li> list, inserting a separator before the first danger item.
	const renderedItems: React.ReactNode[] = [];
	let sepDone = false;
	items.forEach( ( item, i ) => {
		if ( item.danger && ! sepDone ) {
			renderedItems.push(
				<li
					key={ `sep-${ i }` }
					role="separator"
					className="fn-kebab__separator"
					aria-hidden="true"
				/>
			);
			sepDone = true;
		}
		renderedItems.push(
			<li key={ i } role="none">
				<button
					type="button"
					role="menuitem"
					className={ `fn-kebab__item${
						item.danger ? ' fn-kebab__item--danger' : ''
					}` }
					onClick={ () => {
						closeMenu( true );
						item.onClick();
					} }
				>
					{ item.icon ? (
						<span className="fn-kebab__icon" aria-hidden="true">
							{ item.icon }
						</span>
					) : (
						<span
							className="fn-kebab__icon fn-kebab__icon--empty"
							aria-hidden="true"
						/>
					) }
					{ item.label }
				</button>
			</li>
		);
	} );

	// Clamp so the menu never clips outside the viewport.
	// Flip-down: top = anchor.bottom+4, clamped so bottom ≤ viewport.
	const menuTopValue = anchor
		? Math.min( anchor.bottom + 4, window.innerHeight - menuH - 4 )
		: 0;
	// Flip-up: bottom = innerHeight-anchor.top+4, clamped so menu stays in viewport.
	const menuBottomValue = anchor
		? Math.max(
				4,
				Math.min(
					window.innerHeight - anchor.top + 4,
					window.innerHeight - menuH - 4
				)
			)
		: 0;

	const menu =
		open && anchor
			? createPortal(
					<ul
						ref={ menuRef }
						className="fn-kebab__menu"
						role="menu"
						style={ {
							position: 'fixed',
							...( flipUp
								? { bottom: menuBottomValue, top: 'auto' }
								: { top: menuTopValue, bottom: 'auto' } ),
							right: window.innerWidth - anchor.right,
							margin: 0,
							zIndex: 99999,
						} }
					>
						{ renderedItems }
					</ul>,
					getPortalRoot()
				)
			: null;

	return (
		<div className="fn-kebab">
			<button
				ref={ triggerRef }
				type="button"
				className="fn-icon-btn"
				aria-label={ label ?? __( 'More actions', 'feednetic' ) }
				aria-expanded={ open }
				aria-haspopup="menu"
				onClick={ () => ( open ? closeMenu( true ) : openMenu() ) }
			>
				<MoreHorizontal size={ 16 } />
			</button>
			{ menu }
		</div>
	);
}
