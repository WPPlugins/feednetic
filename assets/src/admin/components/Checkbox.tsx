import { useId } from '@wordpress/element';

interface CheckboxProps {
	checked: boolean;
	onChange: ( v: boolean ) => void;
	label: string;
	id?: string;
}

export function Checkbox( { checked, onChange, label, id }: CheckboxProps ) {
	const autoId = useId();
	const inputId = id ?? autoId;

	return (
		<label className="fn-checkbox" htmlFor={ inputId }>
			<input
				id={ inputId }
				type="checkbox"
				className="fn-checkbox__input"
				checked={ checked }
				onChange={ ( e ) => onChange( e.target.checked ) }
			/>
			<span className="fn-checkbox__label">{ label }</span>
		</label>
	);
}
