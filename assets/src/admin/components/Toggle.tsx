import { useId } from '@wordpress/element';

interface ToggleProps {
	checked: boolean;
	onChange: ( v: boolean ) => void;
	label: string;
	hint?: string;
	id?: string;
	disabled?: boolean;
}

export function Toggle( {
	checked,
	onChange,
	label,
	hint,
	id,
	disabled,
}: ToggleProps ) {
	const autoId = useId();
	const inputId = id ?? autoId;

	return (
		<label
			className={ `fn-toggle${ checked ? ' fn-toggle--on' : '' }${
				disabled ? ' fn-toggle--disabled' : ''
			}` }
			htmlFor={ inputId }
		>
			<input
				id={ inputId }
				type="checkbox"
				className="fn-toggle__input"
				checked={ checked }
				onChange={ ( e ) => onChange( e.target.checked ) }
				role="switch"
				aria-checked={ checked }
				disabled={ disabled }
			/>
			<span className="fn-toggle__track" aria-hidden="true">
				<span className="fn-toggle__thumb" />
			</span>
			<span>
				<span className="fn-toggle__label">{ label }</span>
				{ hint && <div className="fn-toggle__hint">{ hint }</div> }
			</span>
		</label>
	);
}
