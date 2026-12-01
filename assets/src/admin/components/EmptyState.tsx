interface EmptyStateProps {
	icon?: React.ReactNode;
	title: string;
	description?: string;
	action?: React.ReactNode;
}

export function EmptyState( {
	icon,
	title,
	description,
	action,
}: EmptyStateProps ) {
	return (
		<div className="fn-empty-state">
			{ icon && <div className="fn-empty-state__icon">{ icon }</div> }
			<p className="fn-empty-state__title">{ title }</p>
			{ description && (
				<p className="fn-empty-state__desc">{ description }</p>
			) }
			{ action }
		</div>
	);
}
