import { AlertTriangle, AlertCircle } from 'lucide-react';

interface BannerProps {
	variant: 'warning' | 'danger';
	children: React.ReactNode;
	action?: React.ReactNode;
}

export function Banner( { variant, children, action }: BannerProps ) {
	const Icon = variant === 'danger' ? AlertCircle : AlertTriangle;
	return (
		<div className={ `fn-banner fn-banner--${ variant }` } role="alert">
			<Icon size={ 16 } aria-hidden="true" style={ { flexShrink: 0 } } />
			<span className="fn-banner__body">{ children }</span>
			{ action && <span className="fn-banner__action">{ action }</span> }
		</div>
	);
}
