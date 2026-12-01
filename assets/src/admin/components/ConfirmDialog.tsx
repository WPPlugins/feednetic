import { __ } from '@wordpress/i18n';
import { Modal } from './Modal';
import { Button } from './Button';

interface ConfirmDialogProps {
	open: boolean;
	title: string;
	message: string;
	confirmLabel?: string;
	onConfirm: () => void;
	onCancel: () => void;
}

export function ConfirmDialog( {
	open,
	title,
	message,
	confirmLabel,
	onConfirm,
	onCancel,
}: ConfirmDialogProps ) {
	return (
		<Modal
			open={ open }
			title={ title }
			onClose={ onCancel }
			compact
			footer={
				<>
					<Button variant="ghost" onClick={ onCancel }>
						{ __( 'Cancel', 'feednetic' ) }
					</Button>
					<Button variant="danger-filled" onClick={ onConfirm }>
						{ confirmLabel ?? __( 'Delete', 'feednetic' ) }
					</Button>
				</>
			}
		>
			<p style={ { margin: 0, color: 'var(--fn-text)', fontSize: 14 } }>
				{ message }
			</p>
		</Modal>
	);
}
