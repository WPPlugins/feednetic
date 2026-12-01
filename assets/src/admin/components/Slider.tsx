interface SliderProps {
	value: number;
	onChange: ( v: number ) => void;
	min?: number;
	max?: number;
	step?: number;
	unit?: string;
	id?: string;
	label?: string;
}

export function Slider( {
	value,
	onChange,
	min = 0,
	max = 100,
	step = 1,
	unit = '',
	id,
	label,
}: SliderProps ) {
	const pct = max > min ? ( ( value - min ) / ( max - min ) ) * 100 : 0;

	if ( label ) {
		return (
			<div className="fn-slider fn-slider--stacked">
				<div className="fn-slider__header">
					<label className="fn-slider__label" htmlFor={ id }>
						{ label }
					</label>
					<span className="fn-slider__chip">
						{ value }
						{ unit ? ' ' + unit : '' }
					</span>
				</div>
				<input
					id={ id }
					type="range"
					className="fn-slider__track fn-slider__track--full"
					min={ min }
					max={ max }
					step={ step }
					value={ value }
					onChange={ ( e ) =>
						onChange( parseInt( e.target.value, 10 ) )
					}
					style={
						{ '--slider-pct': `${ pct }%` } as React.CSSProperties
					}
				/>
			</div>
		);
	}

	return (
		<div className="fn-slider">
			<input
				id={ id }
				type="range"
				className="fn-slider__track"
				min={ min }
				max={ max }
				step={ step }
				value={ value }
				onChange={ ( e ) => onChange( parseInt( e.target.value, 10 ) ) }
			/>
			<span className="fn-slider__chip">
				{ value }
				{ unit }
			</span>
		</div>
	);
}
