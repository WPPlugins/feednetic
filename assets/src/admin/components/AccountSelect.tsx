import { useState, useEffect, useRef, createPortal } from '@wordpress/element';
import { ChevronDown, Check } from 'lucide-react';
import { Avatar } from './Avatar';
import { sourceStatus, type SourceUiStatus } from '../sourceStatus';

export interface AccountOption {
	id: number;
	name: string;
	network: string;
	avatarUrl?: string | null;
	/** Account status; shown (label + colour) when not active. */
	status?: SourceUiStatus;
	nextFetchAt?: number | null;
}

/**
 * Status label from the shared mapping; nothing for active accounts.
 * @param root0
 * @param root0.option
 */
function OptionStatus( { option }: { option: AccountOption } ) {
	if ( ! option.status || option.status === 'active' ) {
		return null;
	}
	const view = sourceStatus( {
		ui_status: option.status,
		next_fetch_at: option.nextFetchAt ?? null,
	} );
	return (
		<span
			className={ `fn-account-select__status fn-account-select__status--${ view.tone }` }
			data-status={ view.status }
		>
			{ view.label }
		</span>
	);
}

interface AccountSelectProps {
	options: AccountOption[];
	value: number | null;
	onChange: ( id: number ) => void;
	'aria-label'?: string;
}

interface Anchor {
	top: number;
	bottom: number;
	left: number;
	width: number;
}

/** Portal inside .feednetic-app so CSS custom properties resolve correctly. */
function getPortalRoot(): Element {
	return document.querySelector( '.feednetic-app' ) ?? document.body;
}

/**
 * Account dropdown: avatar + name + network badge. Menu is portalled and keyboard-operable.
 * @param root0
 * @param root0.options
 * @param root0.value
 * @param root0.onChange
 * @param root0.'aria-label'
 */
export function AccountSelect( {
	options,
	value,
	onChange,
	'aria-label': ariaLabel,
}: AccountSelectProps ) {
	const [ open, setOpen ] = useState( false );
	const [ anchor, setAnchor ] = useState< Anchor | null >( null );
	const triggerRef = useRef< HTMLButtonElement >( null );
	const menuRef = useRef< HTMLUListElement >( null );

	const selected = options.find( ( o ) => o.id === value ) ?? options[ 0 ];

	function openMenu() {
		const rect = triggerRef.current?.getBoundingClientRect();
		if ( ! rect ) {
			return;
		}
		setAnchor( {
			top: rect.top,
			bottom: rect.bottom,
			left: rect.left,
			width: rect.width,
		} );
		setOpen( true );
	}

	function closeMenu( returnFocus = true ) {
		setOpen( false );
		if ( returnFocus ) {
			triggerRef.current?.focus();
		}
	}

	function pick( id: number ) {
		closeMenu( true );
		if ( id !== selected?.id ) {
			onChange( id );
		}
	}

	// Focus the active option once the portal has rendered.
	useEffect( () => {
		if ( ! open ) {
			return;
		}
		requestAnimationFrame( () => {
			const items =
				menuRef.current?.querySelectorAll< HTMLElement >(
					'[role="option"]'
				);
			const active = menuRef.current?.querySelector< HTMLElement >(
				'[aria-selected="true"]'
			);
			( active ?? items?.[ 0 ] )?.focus();
		} );
	}, [ open ] );

	// Close on outside pointer-down and on resize/scroll (menu is position: fixed).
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
		function onViewport() {
			closeMenu( false );
		}
		document.addEventListener( 'mousedown', onPointer );
		window.addEventListener( 'resize', onViewport );
		return () => {
			document.removeEventListener( 'mousedown', onPointer );
			window.removeEventListener( 'resize', onViewport );
		};
	}, [ open ] );

	// Keyboard navigation lives on the document so Esc works before focus reaches the menu.
	useEffect( () => {
		if ( ! open ) {
			return;
		}
		function onKey( e: KeyboardEvent ) {
			const items = Array.from(
				menuRef.current?.querySelectorAll< HTMLElement >(
					'[role="option"]'
				) ?? []
			);
			const idx = items.indexOf(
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
					items[ ( idx + 1 ) % items.length ]?.focus();
					break;
				case 'ArrowUp':
					e.preventDefault();
					items[ ( idx - 1 + items.length ) % items.length ]?.focus();
					break;
				case 'Home':
					e.preventDefault();
					items[ 0 ]?.focus();
					break;
				case 'End':
					e.preventDefault();
					items[ items.length - 1 ]?.focus();
					break;
				case 'Tab':
					closeMenu( false );
					break;
			}
		}
		document.addEventListener( 'keydown', onKey );
		return () => document.removeEventListener( 'keydown', onKey );
	}, [ open ] );

	if ( ! selected ) {
		return null;
	}

	const spaceBelow = anchor
		? window.innerHeight - anchor.bottom - 8
		: Infinity;
	const menuH = Math.min( options.length * 36 + 8, 320 );
	const flipUp = spaceBelow < menuH;

	const menu =
		open && anchor
			? createPortal(
					<ul
						ref={ menuRef }
						className="fn-account-select__menu"
						role="listbox"
						aria-label={ ariaLabel }
						style={ {
							position: 'fixed',
							left: anchor.left,
							// Exactly the trigger's width (the trigger is sized to the widest option).
							width: anchor.width,
							...( flipUp
								? {
										bottom:
											window.innerHeight - anchor.top + 4,
									}
								: { top: anchor.bottom + 4 } ),
							zIndex: 99999,
						} }
					>
						{ options.map( ( opt ) => (
							<li
								key={ opt.id }
								role="option"
								aria-selected={ opt.id === selected.id }
								tabIndex={ -1 }
								className="fn-account-select__option"
								onClick={ () => pick( opt.id ) }
								onKeyDown={ ( e ) => {
									if ( e.key === 'Enter' || e.key === ' ' ) {
										e.preventDefault();
										pick( opt.id );
									}
								} }
							>
								<Avatar
									src={ opt.avatarUrl }
									name={ opt.name }
									size={ 24 }
									network={ opt.network }
								/>
								<span className="fn-account-select__name">
									{ opt.name }
								</span>
								<OptionStatus option={ opt } />
								{ opt.id === selected.id && (
									<Check
										size={ 14 }
										className="fn-account-select__check"
										aria-hidden="true"
									/>
								) }
							</li>
						) ) }
					</ul>,
					getPortalRoot()
				)
			: null;

	return (
		<>
			<button
				ref={ triggerRef }
				type="button"
				className="fn-account-select__trigger"
				aria-label={ selected?.name ?? ariaLabel }
				aria-haspopup="listbox"
				aria-expanded={ open }
				onClick={ () => ( open ? closeMenu( true ) : openMenu() ) }
			>
				{ /* Every option sits in the same grid cell, only the selected one
				     visible, so the trigger is as wide as the widest option
				     (avatar + name + status) and does not change width when
				     another account is picked. */ }
				<span className="fn-account-select__value">
					{ options.map( ( opt ) => (
						<span
							key={ opt.id }
							className="fn-account-select__value-row"
							data-selected={ opt.id === selected.id }
							aria-hidden={ opt.id !== selected.id }
						>
							<Avatar
								src={ opt.avatarUrl }
								name={ opt.name }
								size={ 24 }
								network={ opt.network }
							/>
							<span className="fn-account-select__name">
								{ opt.name }
							</span>
							<OptionStatus option={ opt } />
						</span>
					) ) }
				</span>
				<ChevronDown
					size={ 18 }
					className="fn-account-select__chevron"
					aria-hidden="true"
				/>
			</button>
			{ menu }
		</>
	);
}
