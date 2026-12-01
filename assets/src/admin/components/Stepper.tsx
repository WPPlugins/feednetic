import { __ } from '@wordpress/i18n';

interface StepperProps {
	value: number;
	onChange: ( v: number ) => void;
	min?: number;
	max?: number;
	step?: number;
	id?: string;
}

export function Stepper( {
	value,
	onChange,
	min = 1,
	max = 100,
	step = 1,
	id,
}: StepperProps ) {
	function dec() {
		if ( value - step >= min ) {
			onChange( value - step );
		}
	}
	function inc() {
		if ( value + step <= max ) {
			onChange( value + step );
		}
	}
	function onInput( e: React.ChangeEvent< HTMLInputElement > ) {
		const n = parseInt( e.target.value, 10 );
		if ( ! isNaN( n ) && n >= min && n <= max ) {
			onChange( n );
		}
	}

	return (
		<div className="fn-stepper">
			<button
				type="button"
				className="fn-stepper__btn"
				onClick={ dec }
				disabled={ value <= min }
				aria-label={ __( 'Decrease', 'feednetic' ) }
			>
				−
			</button>
			<input
				id={ id }
				type="number"
				className="fn-stepper__input"
				value={ value }
				min={ min }
				max={ max }
				step={ step }
				onChange={ onInput }
				aria-label={ id ? undefined : String( value ) }
			/>
			<button
				type="button"
				className="fn-stepper__btn"
				onClick={ inc }
				disabled={ value >= max }
				aria-label={ __( 'Increase', 'feednetic' ) }
			>
				+
			</button>
		</div>
	);
}
