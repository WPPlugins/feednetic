import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Check, Copy } from 'lucide-react';
import { Tooltip } from './Tooltip';

export type CopyState = 'idle' | 'copied' | 'manual';

const COPIED_MS = 2000;
const MANUAL_MS = 6000;

/** "Cmd+C" on Apple platforms, "Ctrl+C" elsewhere. */
export function copyShortcutLabel(): string {
	const platform =
		( navigator as Navigator & { userAgentData?: { platform?: string } } )
			.userAgentData?.platform ??
		navigator.platform ??
		'';
	return /mac|iphone|ipad|ipod/i.test( platform ) ? 'Cmd+C' : 'Ctrl+C';
}

/**
 * The one copy behaviour used by every copy button in the plugin.
 *
 * copy(text) writes to the clipboard and reports "copied" for ~2 s. When the
 * Clipboard API is missing or refuses (insecure context, permissions), the
 * state becomes "manual": the caller shows the text selected in a read-only
 * field (see CopyButton) and the hint "Press Cmd/Ctrl+C".
 */
export function useCopy(): {
	state: CopyState;
	copy: ( text: string ) => Promise< CopyState >;
	reset: () => void;
} {
	const [ state, setState ] = useState< CopyState >( 'idle' );
	const timer = useRef< number | undefined >( undefined );

	const settle = useCallback( ( next: CopyState ) => {
		window.clearTimeout( timer.current );
		setState( next );
		if ( next !== 'idle' ) {
			timer.current = window.setTimeout(
				() => setState( 'idle' ),
				next === 'copied' ? COPIED_MS : MANUAL_MS
			);
		}
	}, [] );

	useEffect( () => () => window.clearTimeout( timer.current ), [] );

	const copy = useCallback(
		async ( text: string ): Promise< CopyState > => {
			try {
				if ( ! navigator.clipboard?.writeText ) {
					throw new Error( 'Clipboard API unavailable' );
				}
				await navigator.clipboard.writeText( text );
				settle( 'copied' );
				return 'copied';
			} catch {
				settle( 'manual' );
				return 'manual';
			}
		},
		[ settle ]
	);

	return { state, copy, reset: () => settle( 'idle' ) };
}

interface CopyButtonProps {
	/** Text placed on the clipboard. */
	text: string;
	/** Idle label (also the accessible name / tooltip for the icon variant). */
	label: string;
	/** icon = square icon button with tooltip; button = fn-btn; link = text link. */
	variant?: 'icon' | 'button' | 'link';
	/** fn-btn variant when variant="button". */
	buttonVariant?: 'secondary' | 'neutral' | 'primary';
	size?: 'sm' | 'md';
	disabled?: boolean;
	className?: string;
	/** Hide the copy icon in the idle state (button/link variants). */
	hideIdleIcon?: boolean;
}

/**
 * Copy button with built-in feedback: "Copied" + check icon for ~2 s, or —
 * when the clipboard is unavailable — the text selected in a small read-only
 * field with "Press Cmd/Ctrl+C". Result is announced to screen readers.
 * @param root0
 * @param root0.text
 * @param root0.label
 * @param root0.variant
 * @param root0.buttonVariant
 * @param root0.size
 * @param root0.disabled
 * @param root0.className
 * @param root0.hideIdleIcon
 */
export function CopyButton( {
	text,
	label,
	variant = 'button',
	buttonVariant = 'neutral',
	size = 'sm',
	disabled,
	className = '',
	hideIdleIcon = false,
}: CopyButtonProps ) {
	const { state, copy } = useCopy();
	const fieldRef = useRef< HTMLInputElement >( null );

	// Manual fallback: select the text so Cmd/Ctrl+C copies it.
	useEffect( () => {
		if ( state === 'manual' && fieldRef.current ) {
			fieldRef.current.focus();
			fieldRef.current.select();
		}
	}, [ state ] );

	const copiedLabel = __( 'Copied', 'feednetic' );
	const manualHint = sprintf(
		/* translators: %s: keyboard shortcut, "Cmd+C" or "Ctrl+C" */
		__( 'Press %s', 'feednetic' ),
		copyShortcutLabel()
	);
	const currentLabel = state === 'copied' ? copiedLabel : label;
	const Icon = state === 'copied' ? Check : Copy;

	function onClick( e: React.MouseEvent ) {
		e.stopPropagation();
		if ( ! disabled ) {
			void copy( text );
		}
	}

	let control: JSX.Element;
	if ( variant === 'icon' ) {
		control = (
			<Tooltip content={ currentLabel }>
				<button
					type="button"
					className={ `fn-icon-btn fn-copy-btn${
						size === 'sm' ? ' fn-icon-btn--sm' : ''
					}${ state === 'copied' ? ' fn-copy-btn--copied' : '' }` }
					aria-label={ currentLabel }
					aria-disabled={ disabled ? 'true' : undefined }
					onClick={ onClick }
					data-copy-state={ state }
				>
					<Icon size={ 16 } aria-hidden="true" />
				</button>
			</Tooltip>
		);
	} else {
		const base =
			variant === 'link'
				? 'fn-link fn-link--button'
				: `fn-btn fn-btn--${ buttonVariant } fn-btn--${ size }`;
		control = (
			<button
				type="button"
				className={ `${ base } fn-copy-btn${
					state === 'copied' ? ' fn-copy-btn--copied' : ''
				}` }
				onClick={ onClick }
				disabled={ disabled }
				data-copy-state={ state }
			>
				{ ( state === 'copied' || ! hideIdleIcon ) && (
					<Icon size={ 14 } aria-hidden="true" />
				) }
				{ currentLabel }
			</button>
		);
	}

	return (
		<span className={ `fn-copy${ className ? ' ' + className : '' }` }>
			{ control }
			{ state === 'manual' && (
				<span className="fn-copy__manual">
					<input
						ref={ fieldRef }
						className="fn-input fn-input--sm fn-copy__field"
						readOnly
						value={ text }
						aria-label={ label }
						onClick={ ( e ) => e.stopPropagation() }
						onFocus={ ( e ) => e.currentTarget.select() }
					/>
					<span className="fn-copy__hint">{ manualHint }</span>
				</span>
			) }
			<span className="fn-sr-only" role="status" aria-live="polite">
				{ state === 'copied' && copiedLabel }
				{ state === 'manual' && manualHint }
			</span>
		</span>
	);
}
