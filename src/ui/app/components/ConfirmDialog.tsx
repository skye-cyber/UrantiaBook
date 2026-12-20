import { useApp } from '../state/AppContext';
import { Button, Modal } from './ui';

export function ConfirmDialog() {
    const { confirmState, resolveConfirm } = useApp();
    return (
        <Modal
            open={Boolean(confirmState)}
            onClose={() => resolveConfirm(false)}
            labelledBy="confirm-title"
        >
            {confirmState && (
                <div className="p-5 sm:p-6">
                    <h2
                        id="confirm-title"
                        className="font-ub-display text-lg font-semibold tracking-tight text-ub-text"
                    >
                        {confirmState.title ?? 'Are you sure?'}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-ub-text-soft">
                        {confirmState.message}
                    </p>
                    <div className="mt-5 flex justify-end gap-2">
                        <Button variant="ghost" onClick={() => resolveConfirm(false)}>
                            {confirmState.cancelLabel ?? 'Cancel'}
                        </Button>
                        <Button
                            variant={confirmState.danger ? 'danger' : 'primary'}
                            onClick={() => resolveConfirm(true)}
                        >
                            {confirmState.confirmLabel ?? 'Confirm'}
                        </Button>
                    </div>
                </div>
            )}
        </Modal>
    );
}
