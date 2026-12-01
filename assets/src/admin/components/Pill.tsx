interface PillProps {
	variant: 'success' | 'warning' | 'danger' | 'neutral' | 'published';
	dot?: boolean;
	children: React.ReactNode;
}

export function Pill( { variant, dot = true, children }: PillProps ) {
	return (
		<span className={ `fn-pill fn-pill--${ variant }` }>
			{ dot && <span className="fn-pill__dot" aria-hidden="true" /> }
			{ children }
		</span>
	);
}
