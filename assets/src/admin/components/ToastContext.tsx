import {
	createContext,
	useContext,
	useState,
	useCallback,
	createPortal,
} from '@wordpress/element';
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react';

interface ToastAction {
	label: string;
	onClick: () => void;
}

interface ToastItem {
	id: string;
	message: string;
	type: 'success' | 'error' | 'info';
	action?: ToastAction;
}

interface ToastContextValue {
	addToast: (
		message: string,
		type?: ToastItem[ 'type' ],
		action?: ToastAction,
		duration?: number
	) => void;
}

const ToastContext = createContext< ToastContextValue >( {
	addToast: () => undefined,
} );

export function useToast() {
	return useContext( ToastContext );
}

let nextId = 0;

export function ToastProvider( { children }: { children: React.ReactNode } ) {
	const [ toasts, setToasts ] = useState< ToastItem[] >( [] );

	const addToast = useCallback(
		(
			message: string,
			type: ToastItem[ 'type' ] = 'info',
			action?: ToastAction,
			duration = 3000
		) => {
			const id = String( ++nextId );
			setToasts( ( prev ) => [ ...prev, { id, message, type, action } ] );
			setTimeout( () => {
				setToasts( ( prev ) => prev.filter( ( t ) => t.id !== id ) );
			}, duration );
		},
		[]
	);

	function dismiss( id: string ) {
		setToasts( ( prev ) => prev.filter( ( t ) => t.id !== id ) );
	}

	const iconMap = {
		success: <CheckCircle size={ 16 } aria-hidden="true" />,
		error: <AlertCircle size={ 16 } aria-hidden="true" />,
		info: <Info size={ 16 } aria-hidden="true" />,
	};

	return (
		<ToastContext.Provider value={ { addToast } }>
			{ children }
			{ createPortal(
				<div
					className="fn-toast-container"
					role="log"
					aria-live="polite"
				>
					{ toasts.map( ( t ) => (
						<div
							key={ t.id }
							className={ `fn-toast fn-toast--${ t.type }` }
							role="status"
						>
							{ iconMap[ t.type ] }
							<span style={ { flex: 1 } }>{ t.message }</span>
							{ t.action && (
								<button
									type="button"
									onClick={ () => {
										t.action!.onClick();
										dismiss( t.id );
									} }
									style={ {
										background: 'none',
										border: 'none',
										color: 'inherit',
										cursor: 'pointer',
										padding: '0 4px',
										fontWeight: 600,
										fontSize: 'inherit',
										textDecoration: 'underline',
										opacity: 0.9,
									} }
								>
									{ t.action.label }
								</button>
							) }
							<button
								type="button"
								onClick={ () => dismiss( t.id ) }
								aria-label="Dismiss"
								style={ {
									background: 'none',
									border: 'none',
									color: 'inherit',
									cursor: 'pointer',
									padding: 0,
									display: 'flex',
									opacity: 0.7,
								} }
							>
								<X size={ 14 } />
							</button>
						</div>
					) ) }
				</div>,
				document.body
			) }
		</ToastContext.Provider>
	);
}
