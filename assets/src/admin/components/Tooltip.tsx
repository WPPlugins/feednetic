import { useState, useRef, createPortal } from '@wordpress/element';

interface TooltipProps {
	content: React.ReactNode;
	children: React.ReactElement;
	position?: 'above' | 'below' | 'right';
}

interface Coords {
	top: number;
	left: number;
}

/** Portal inside .feednetic-app so CSS custom properties resolve correctly. */
function getPortalRoot(): Element {
	return document.querySelector( '.feednetic-app' ) ?? document.body;
}

export function Tooltip( {
	content,
	children,
	position = 'above',
}: TooltipProps ) {
	const [ visible, setVisible ] = useState( false );
	const [ coords, setCoords ] = useState< Coords >( { top: 0, left: 0 } );
	const wrapRef = useRef< HTMLSpanElement >( null );

	if ( ! content ) {
		return children;
	}

	function show() {
		const rect = wrapRef.current?.getBoundingClientRect();
		if ( ! rect ) {
			return;
		}
		let top: number;
		let left: number;
		if ( position === 'below' ) {
			top = rect.bottom + 6;
			left = rect.left + rect.width / 2;
		} else if ( position === 'right' ) {
			top = rect.top + rect.height / 2;
			left = rect.right + 8;
		} else {
			top = rect.top - 6;
			left = rect.left + rect.width / 2;
		}
		setCoords( { top, left } );
		setVisible( true );
	}

	function getTransform(): string {
		if ( position === 'below' ) {
			return 'translateX(-50%)';
		}
		if ( position === 'right' ) {
			return 'translateY(-50%)';
		}
		return 'translateX(-50%) translateY(-100%)';
	}

	const tip = visible
		? createPortal(
				<span
					className="fn-tooltip__content"
					aria-hidden="true"
					style={ {
						position: 'fixed',
						top: coords.top,
						left: coords.left,
						bottom: 'auto',
						transform: getTransform(),
						opacity: 1,
						pointerEvents: 'none',
						zIndex: 99998,
					} }
				>
					{ content }
				</span>,
				getPortalRoot()
			)
		: null;

	return (
		<span
			ref={ wrapRef }
			className="fn-tooltip"
			onMouseEnter={ show }
			onMouseLeave={ () => setVisible( false ) }
			onFocus={ show }
			onBlur={ () => setVisible( false ) }
		>
			{ children }
			{ tip }
		</span>
	);
}
