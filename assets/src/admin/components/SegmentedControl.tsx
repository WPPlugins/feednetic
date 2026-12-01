interface Option< T extends string > {
	value: T;
	label: string;
}

interface SegmentedControlProps< T extends string > {
	options: Option< T >[];
	value: T;
	onChange: ( v: T ) => void;
	name?: string;
}

export function SegmentedControl< T extends string >( {
	options,
	value,
	onChange,
}: SegmentedControlProps< T > ) {
	return (
		<div className="fn-segmented" role="group">
			{ options.map( ( opt ) => (
				<button
					key={ opt.value }
					type="button"
					role="radio"
					aria-checked={ opt.value === value }
					onClick={ () => onChange( opt.value ) }
					className={ `fn-segmented__option${
						opt.value === value
							? ' fn-segmented__option--active'
							: ''
					}` }
				>
					{ opt.label }
				</button>
			) ) }
		</div>
	);
}
