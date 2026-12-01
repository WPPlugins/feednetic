import { Tooltip } from './Tooltip';

interface IconButtonProps {
	label: string;
	onClick?: ( e: React.MouseEvent< HTMLButtonElement > ) => void;
	disabled?: boolean;
	size?: 'md' | 'sm';
	className?: string;
	children: React.ReactNode;
	type?: 'button' | 'submit';
}

export function IconButton( {
	label,
	onClick,
	disabled,
	size = 'md',
	className = '',
	children,
	type = 'button',
}: IconButtonProps ) {
	return (
		<Tooltip content={ label }>
			<button
				type={ type }
				aria-label={ label }
				aria-disabled={ disabled ? 'true' : undefined }
				onClick={ disabled ? undefined : onClick }
				className={ `fn-icon-btn${
					size === 'sm' ? ' fn-icon-btn--sm' : ''
				}${ className ? ' ' + className : '' }` }
			>
				{ children }
			</button>
		</Tooltip>
	);
}
