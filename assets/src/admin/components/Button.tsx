import { forwardRef } from '@wordpress/element';

interface ButtonProps {
	variant?:
		| 'primary'
		| 'secondary'
		| 'neutral'
		| 'ghost'
		| 'danger'
		| 'danger-filled';
	size?: 'md' | 'sm';
	disabled?: boolean;
	onClick?: ( e: React.MouseEvent< HTMLButtonElement > ) => void;
	children: React.ReactNode;
	type?: 'button' | 'submit';
	className?: string;
	'aria-label'?: string;
}

export const Button = forwardRef< HTMLButtonElement, ButtonProps >(
	function ButtonInner(
		{
			variant = 'secondary',
			size = 'md',
			disabled,
			onClick,
			children,
			type = 'button',
			className = '',
			'aria-label': ariaLabel,
		},
		ref
	) {
		return (
			<button
				ref={ ref }
				type={ type }
				disabled={ disabled }
				onClick={ onClick }
				aria-label={ ariaLabel }
				className={ `fn-btn fn-btn--${ variant } fn-btn--${ size }${
					className ? ' ' + className : ''
				}` }
			>
				{ children }
			</button>
		);
	}
);
