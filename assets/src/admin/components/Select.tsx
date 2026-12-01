import { useState, useRef, useEffect } from '@wordpress/element';
import { ChevronDown, Check } from 'lucide-react';

interface SelectOption {
	value: string;
	label: string;
}

interface SelectProps {
	options: SelectOption[];
	value: string;
	onChange: ( v: string ) => void;
	size?: 'md' | 'sm';
	id?: string;
	'aria-label'?: string;
}

export function Select( {
	options,
	value,
	onChange,
	size = 'md',
	id,
	'aria-label': ariaLabel,
}: SelectProps ) {
	const [ open, setOpen ] = useState( false );
	const ref = useRef< HTMLDivElement >( null );

	const selected = options.find( ( o ) => o.value === value );

	useEffect( () => {
		if ( ! open ) {
			return;
		}
		function onDown( e: MouseEvent ) {
			if ( ref.current && ! ref.current.contains( e.target as Node ) ) {
				setOpen( false );
			}
		}
		document.addEventListener( 'mousedown', onDown );
		return () => document.removeEventListener( 'mousedown', onDown );
	}, [ open ] );

	function pick( v: string ) {
		onChange( v );
		setOpen( false );
	}

	return (
		<div
			className={ `fn-select-custom${
				open ? ' fn-select-custom--open' : ''
			}${ size === 'sm' ? ' fn-select-custom--sm' : '' }` }
			ref={ ref }
		>
			<button
				type="button"
				id={ id }
				aria-label={ ariaLabel }
				aria-haspopup="listbox"
				aria-expanded={ open }
				className="fn-select-custom__trigger"
				onClick={ () => setOpen( ( v ) => ! v ) }
			>
				<span className="fn-select-custom__label">
					{ selected?.label ?? '' }
				</span>
				<ChevronDown
					size={ 16 }
					className={ `fn-select-custom__chevron${
						open ? ' fn-select-custom__chevron--open' : ''
					}` }
					aria-hidden="true"
				/>
			</button>

			{ open && (
				<ul
					className="fn-select-custom__menu"
					role="listbox"
					aria-label={ ariaLabel }
				>
					{ options.map( ( opt ) => (
						<li
							key={ opt.value }
							role="option"
							aria-selected={ opt.value === value }
							className={ `fn-select-custom__option${
								opt.value === value
									? ' fn-select-custom__option--active'
									: ''
							}` }
							onClick={ () => pick( opt.value ) }
							onKeyDown={ ( e ) => {
								if ( e.key === 'Enter' || e.key === ' ' ) {
									pick( opt.value );
								}
							} }
							tabIndex={ 0 }
						>
							<span className="fn-select-custom__option-label">
								{ opt.label }
							</span>
							{ opt.value === value && (
								<Check
									size={ 14 }
									className="fn-select-custom__check"
									aria-hidden="true"
								/>
							) }
						</li>
					) ) }
				</ul>
			) }
		</div>
	);
}
