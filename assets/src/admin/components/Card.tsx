interface CardProps {
	children: React.ReactNode;
	noPad?: boolean;
	className?: string;
}

export function Card( { children, noPad, className = '' }: CardProps ) {
	return (
		<div
			className={ `fn-card-new${ noPad ? ' fn-card-new--no-pad' : '' }${
				className ? ' ' + className : ''
			}` }
		>
			{ children }
		</div>
	);
}
