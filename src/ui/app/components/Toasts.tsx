import { useApp, type ToastTone } from '../state/AppContext';
import { Icon, type IconName } from './ui';

const TONE_ICON: Record<ToastTone, IconName> = {
    info: 'info',
    success: 'check',
    error: 'alert',
};

export function Toasts() {
    const { toasts, dismissToast } = useApp();
    return (
        <div
            aria-live="polite"
            aria-atomic="false"
            className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top)+10px)] z-[140] flex flex-col items-center gap-2 px-3"
        >
            {toasts.map((toast) => (
                <div
                    key={toast.id}
                    role="status"
                    className="ub-animate-up pointer-events-auto flex items-center gap-2 rounded-full bg-ub-text py-2 pr-2 pl-3.5 text-xs font-medium text-ub-bg shadow-ub-lg"
                >
                    <Icon name={TONE_ICON[toast.tone]} size={13} />
                    <span>{toast.message}</span>
                    <button
                        onClick={() => dismissToast(toast.id)}
                        aria-label="Dismiss notification"
                        className="rounded-full p-1 opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ub-bg/60"
                    >
                        <Icon name="close" size={12} />
                    </button>
                </div>
            ))}
        </div>
    );
}
