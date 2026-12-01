import { useEffect, useRef, createPortal } from '@wordpress/element';
import { X } from 'lucide-react';
import { __ } from '@wordpress/i18n';

function getPortalRoot(): Element {
	return document.querySelector( '.feednetic-app' ) ?? document.body;
}

interface ModalProps {
	open: boolean;
	onClose: () => void;
	title: string;
	children: React.ReactNode;
	footer?: React.ReactNode;
	dirty?: boolean;
	wide?: boolean;
	compact?: boolean;
}

export function Modal( {
	open,
	onClose,
	title,
	children,
	footer,
	dirty,
	wide,
	compact,
}: ModalProps ) {
	const boxRef = useRef< HTMLDivElement >( null );

	useEffect( () => {
		if ( ! open ) {
			return;
		}

		function onKey( e: KeyboardEvent ) {
			if ( e.key === 'Escape' && ! dirty ) {
				onClose();
			}
			if ( e.key === 'Tab' && boxRef.current ) {
				trapFocus( e, boxRef.current );
			}
		}
		document.addEventListener( 'keydown', onKey );
		return () => document.removeEventListener( 'keydown', onKey );
	}, [ open, dirty, onClose ] );

	useEffect( () => {
		if ( open ) {
			const prev = ( boxRef.current?.ownerDocument ?? document )
				.activeElement as HTMLElement | null;
			boxRef.current?.focus();
			return () => prev?.focus();
		}
	}, [ open ] );

	if ( ! open ) {
		return null;
	}

	function onBackdropClick( e: React.MouseEvent ) {
		if ( e.target === e.currentTarget && ! dirty ) {
			onClose();
		}
	}

	const content = (
		<div
			className="fn-modal-overlay"
			role="presentation"
			onMouseDown={ onBackdropClick }
		>
			<div
				ref={ boxRef }
				role="dialog"
				aria-modal="true"
				aria-labelledby="fn-modal-title"
				className={ `fn-modal-box${
					wide ? ' fn-modal-box--wide' : ''
				}${ compact ? ' fn-modal-box--compact' : '' }` }
				tabIndex={ -1 }
			>
				<div className="fn-modal__header">
					<h2 id="fn-modal-title" className="fn-modal__title">
						{ title }
					</h2>
					{ ! compact && (
						<button
							type="button"
							className="fn-modal__close"
							onClick={ onClose }
							aria-label={ __( 'Close', 'feednetic' ) }
						>
							<X size={ 16 } />
						</button>
					) }
				</div>
				<div className="fn-modal__body">{ children }</div>
				{ footer && <div className="fn-modal__footer">{ footer }</div> }
			</div>
		</div>
	);

	return createPortal( content, getPortalRoot() );
}

function trapFocus( e: KeyboardEvent, container: HTMLElement ) {
	const focusable = Array.from(
		container.querySelectorAll< HTMLElement >(
			'a, button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
		)
	);
	if ( focusable.length === 0 ) {
		return;
	}
	const first = focusable[ 0 ];
	const last = focusable[ focusable.length - 1 ];
	const activeEl = container.ownerDocument.activeElement;
	if ( e.shiftKey && activeEl === first ) {
		e.preventDefault();
		last.focus();
	} else if ( ! e.shiftKey && activeEl === last ) {
		e.preventDefault();
		first.focus();
	}
}
