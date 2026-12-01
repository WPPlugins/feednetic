interface Column {
	key: string;
	label: string;
	width?: string;
}

interface TableProps {
	columns: Column[];
	children: React.ReactNode;
}

export function Table( { columns, children }: TableProps ) {
	return (
		<div className="fn-table-wrap">
			<table className="fn-table">
				<thead>
					<tr>
						{ columns.map( ( col ) => (
							<th
								key={ col.key }
								style={
									col.width ? { width: col.width } : undefined
								}
							>
								{ col.label }
							</th>
						) ) }
					</tr>
				</thead>
				<tbody>{ children }</tbody>
			</table>
		</div>
	);
}
