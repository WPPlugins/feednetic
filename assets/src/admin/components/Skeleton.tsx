interface SkeletonProps {
	width?: string | number;
	height?: string | number;
	radius?: string | number;
	className?: string;
}

export function Skeleton( {
	width = '100%',
	height = 16,
	radius,
	className = '',
}: SkeletonProps ) {
	return (
		<span
			className={ `fn-skeleton${ className ? ' ' + className : '' }` }
			aria-hidden="true"
			style={ {
				width,
				height,
				borderRadius: radius,
				display: 'block',
			} }
		/>
	);
}

/**
 * Placeholder table rows. `cols` must match the table's column count: with
 * `table-layout: fixed` an over-wide colspan would add phantom columns and
 * squeeze the real ones while loading.
 * @param root0
 * @param root0.rows
 * @param root0.cols
 */
export function SkeletonRows( {
	rows = 3,
	cols,
}: {
	rows?: number;
	cols: number;
} ) {
	return (
		<>
			{ Array.from( { length: rows } ).map( ( _, i ) => (
				<tr key={ i } className="fn-skeleton-row">
					<td colSpan={ cols } style={ { padding: 0 } }>
						<Skeleton height={ 56 } radius={ 0 } />
					</td>
				</tr>
			) ) }
		</>
	);
}
