/**
 * Small, dependency-free UI primitives shared by the new app.
 */

import {
    useEffect,
    useId,
    useRef,
    type ButtonHTMLAttributes,
    type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

const ICON_PATHS = {
    menu: <><path d="M4 7h16" /><path d="M4 12h16" /><path d="M4 17h16" /></>,
    close: <><path d="M6 6l12 12" /><path d="M18 6L6 18" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.2-3.2" /></>,
    'chevron-left': <path d="M15 5l-7 7 7 7" />,
    'chevron-right': <path d="M9 5l7 7-7 7" />,
    'chevron-down': <path d="M5 9l7 7 7-7" />,
    'chevron-up': <path d="M5 15l7-7 7 7" />,
    home: <><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z" /><path d="M4 20.5A2.5 2.5 0 016.5 18H20v3H6.5" /></>,
    bookmark: <path d="M6 4h12v17l-6-4.2L6 21z" />,
    heart: <path d="M12 20s-7-4.4-7-9.3A4 4 0 0112 8a4 4 0 017 2.7C19 15.6 12 20 12 20z" />,
    note: <><path d="M5 4h11l3 3v13H5z" /><path d="M8 9h8M8 13h8M8 17h5" /></>,
    highlight: <><path d="M5 21h14" /><path d="M7.5 16.5l-1 3.5 3.5-1L19 10l-2.5-2.5z" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3v2.2M12 18.8V21M4.2 7.5l1.9 1.1M17.9 15.4l1.9 1.1M4.2 16.5l1.9-1.1M17.9 8.6l1.9-1.1" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
    moon: <path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" />,
    monitor: <><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M9 20h6M12 16v4" /></>,
    minus: <path d="M5 12h14" />,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
    check: <path d="M5 13l4 4L19 7" />,
    trash: <><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></>,
    copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5h10" /></>,
    volume: <><path d="M4 10v4h3l4 4V6L7 10z" /><path d="M15 9a4 4 0 010 6M17.5 6.5a8 8 0 010 11" /></>,
    'volume-off': <><path d="M4 10v4h3l4 4V6L7 10z" /><path d="M16 9l5 6M21 9l-5 6" /></>,
    play: <path d="M8 5l11 7-11 7z" />,
    pause: <><path d="M8 5v14" /><path d="M16 5v14" /></>,
    stop: <rect x="6" y="6" width="12" height="12" rx="1.5" />,
    'arrow-left': <><path d="M20 12H5" /><path d="M11 6l-6 6 6 6" /></>,
    'arrow-right': <><path d="M4 12h15" /><path d="M13 6l6 6-6 6" /></>,
    more: <><circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.2" fill="currentColor" stroke="none" /></>,
    history: <><path d="M3.5 12a8.5 8.5 0 108.5-8.5A8.4 8.4 0 006 6" /><path d="M3.5 3.5V7H7" /><path d="M12 8v4.5l3 2" /></>,
    shuffle: <><path d="M4 6h3l10 12h3" /><path d="M17 15l3 3-3 3" /><path d="M4 18h3l3-3.6" /><path d="M14 8.6L17 6h3" /><path d="M17 3l3 3-3 3" /></>,
    list: <><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" /><circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" /></>,
    type: <><path d="M4 6V4h16v2" /><path d="M12 4v16" /><path d="M8 20h8" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><circle cx="12" cy="8" r="0.9" fill="currentColor" stroke="none" /></>,
    alert: <><path d="M12 3l10 18H2z" /><path d="M12 9v5" /><circle cx="12" cy="17.5" r="0.9" fill="currentColor" stroke="none" /></>,
    edit: <><path d="M4 20h4L20 8l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
    filter: <path d="M3 5h18l-7 8v6l-4 2v-8z" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5.5l3.5 2" /></>,
    sparkle: <><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" /></>,
    quote: <><path d="M7 7h4v5H8c0 2 1 3 3 3" /><path d="M14 7h4v5h-3c0 2 1 3 3 3" /></>,
    external: <><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M19 14v6H4V5h6" /></>,
    eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
    save: <><path d="M5 3h12l3 3v15H5z" /><path d="M8 3v6h8V3" /><path d="M8 15h8v6H8z" /></>,
    download: <><path d="M12 3v12" /><path d="M7 11l5 5 5-5" /><path d="M4 20h16" /></>,
    upload: <><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 20h16" /></>,
    compass: <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></>,
} as const;

export type IconName = keyof typeof ICON_PATHS;

export function Icon({
    name,
    size = 20,
    className = '',
    strokeWidth = 1.75,
}: {
    name: IconName;
    size?: number;
    className?: string;
    strokeWidth?: number;
}) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
            className={className}
        >
            {ICON_PATHS[name]}
        </svg>
    );
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
    primary:
        'bg-ub-primary text-white hover:bg-ub-primary-hover shadow-ub-sm dark:text-[#10131c]',
    secondary:
        'bg-ub-surface-raised text-ub-text border border-ub-border hover:bg-ub-surface-sunken',
    ghost: 'text-ub-text-soft hover:bg-ub-surface-sunken hover:text-ub-text',
    danger: 'bg-ub-danger text-white hover:opacity-90',
    subtle: 'bg-ub-primary-soft text-ub-primary hover:brightness-95 dark:hover:brightness-110',
};

// Touch targets are at least 44 px on small screens; desktop keeps a denser
// scale. This is a reading app that ships on phones, so mobile wins.
const BUTTON_SIZES: Record<ButtonSize, string> = {
    sm: 'h-11 px-3 text-[13px] gap-1.5 rounded-ub-sm sm:h-8',
    md: 'h-11 px-4 text-sm gap-2 rounded-ub-md sm:h-10',
    lg: 'h-12 px-5 text-[15px] gap-2 rounded-ub-md',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    icon?: IconName;
    iconRight?: IconName;
    block?: boolean;
}

export function Button({
    variant = 'secondary',
    size = 'md',
    icon,
    iconRight,
    block,
    className = '',
    children,
    ...rest
}: ButtonProps) {
    return (
        <button
            className={`inline-flex items-center justify-center font-medium select-none transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ub-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-ub-bg disabled:opacity-45 disabled:pointer-events-none ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${block ? 'w-full' : ''} ${className}`}
            {...rest}
        >
            {icon && <Icon name={icon} size={size === 'sm' ? 15 : 17} />}
            {children}
            {iconRight && <Icon name={iconRight} size={size === 'sm' ? 15 : 17} />}
        </button>
    );
}

export function IconButton({
    label,
    icon,
    size = 18,
    active = false,
    variant = 'ghost',
    className = '',
    ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
    label: string;
    icon: IconName;
    size?: number;
    active?: boolean;
    variant?: 'ghost' | 'secondary' | 'primary';
}) {
    const look =
        variant === 'primary'
            ? 'bg-ub-primary text-white dark:text-[#10131c]'
            : variant === 'secondary'
                ? 'border border-ub-border bg-ub-surface-raised text-ub-text-soft'
                : active
                    ? 'bg-ub-primary-soft text-ub-primary'
                    : 'text-ub-text-soft hover:bg-ub-surface-sunken hover:text-ub-text';
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-ub-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ub-primary/60 sm:h-10 sm:w-10 ${look} ${className}`}
            {...rest}
        >
            <Icon name={icon} size={size} />
        </button>
    );
}

// ---------------------------------------------------------------------------
// Form controls
// ---------------------------------------------------------------------------

export function Segmented<T extends string>({
    options,
    value,
    onChange,
    ariaLabel,
    className = '',
}: {
    options: Array<{ value: T; label: ReactNode }>;
    value: T;
    onChange: (value: T) => void;
    ariaLabel: string;
    className?: string;
}) {
    return (
        <div
            role="tablist"
            aria-label={ariaLabel}
            className={`inline-flex items-center gap-0.5 rounded-ub-md bg-ub-surface-sunken p-0.5 ${className}`}
        >
            {options.map((option) => {
                const selected = option.value === value;
                return (
                    <button
                        key={option.value}
                        role="tab"
                        aria-selected={selected}
                        onClick={() => onChange(option.value)}
                        className={`min-h-11 flex-1 rounded-[7px] px-3 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ub-primary/60 sm:min-h-8 ${
                            selected
                                ? 'bg-ub-surface-raised text-ub-text shadow-ub-sm'
                                : 'text-ub-muted hover:text-ub-text'
                        }`}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

export function Switch({
    checked,
    onChange,
    label,
    description,
    disabled,
}: {
    checked: boolean;
    onChange: (value: boolean) => void;
    label: string;
    description?: string;
    disabled?: boolean;
}) {
    const id = useId();
    return (
        <div className={`flex items-center justify-between gap-4 py-2.5 ${disabled ? 'opacity-50' : ''}`}>
            <div className="min-w-0">
                <label htmlFor={id} className="block text-sm font-medium text-ub-text">
                    {label}
                </label>
                {description && <p className="mt-0.5 text-xs text-ub-muted">{description}</p>}
            </div>
            <button
                id={id}
                role="switch"
                type="button"
                aria-checked={checked}
                aria-label={label}
                disabled={disabled}
                onClick={() => onChange(!checked)}
                className="group flex h-11 w-12 shrink-0 items-center justify-center focus-visible:outline-none"
            >
                <span
                    aria-hidden="true"
                    className={`relative block h-6 w-11 rounded-full transition-colors duration-200 group-focus-visible:ring-2 group-focus-visible:ring-ub-primary/60 group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-ub-surface ${
                        checked ? 'bg-ub-primary' : 'bg-ub-border-strong'
                    }`}
                >
                    <span
                        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                            checked ? 'translate-x-5' : ''
                        }`}
                    />
                </span>
            </button>
        </div>
    );
}

export function Range({
    label,
    value,
    min,
    max,
    step = 1,
    onChange,
    format = (v: number) => String(v),
}: {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    onChange: (value: number) => void;
    format?: (value: number) => string;
}) {
    const id = useId();
    return (
        <div className="py-2.5">
            <div className="mb-1.5 flex items-baseline justify-between">
                <label htmlFor={id} className="text-sm font-medium text-ub-text">
                    {label}
                </label>
                <span className="font-ub-mono text-xs text-ub-muted">{format(value)}</span>
            </div>
            <input
                id={id}
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(event) => onChange(Number(event.target.value))}
                className="ub-range w-full"
            />
        </div>
    );
}

export function Select<T extends string>({
    label,
    value,
    options,
    onChange,
    className = '',
}: {
    label: string;
    value: T;
    options: Array<{ value: T; label: string }>;
    onChange: (value: T) => void;
    className?: string;
}) {
    const id = useId();
    return (
        <div className={`py-2.5 ${className}`}>
            <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ub-text">
                {label}
            </label>
            <div className="relative">
                <select
                    id={id}
                    value={value}
                    onChange={(event) => onChange(event.target.value as T)}
                    className="h-11 w-full appearance-none rounded-ub-md border border-ub-border bg-ub-surface-raised px-3 pr-9 text-sm text-ub-text focus:border-ub-primary focus:outline-none focus:ring-2 focus:ring-ub-primary/30 sm:h-10"
                >
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
                <Icon
                    name="chevron-down"
                    size={16}
                    className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ub-muted"
                />
            </div>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Overlays
// ---------------------------------------------------------------------------

const FOCUSABLE =
    'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export function Modal({
    open,
    onClose,
    children,
    labelledBy,
    variant = 'dialog',
    className = '',
}: {
    open: boolean;
    onClose: () => void;
    children: ReactNode;
    labelledBy?: string;
    variant?: 'dialog' | 'sheet' | 'full' | 'drawer';
    className?: string;
}) {
    const panelRef = useRef<HTMLDivElement>(null);
    const previousFocus = useRef<HTMLElement | null>(null);

    useEffect(() => {
        if (!open) return;
        previousFocus.current = document.activeElement as HTMLElement | null;
        const panel = panelRef.current;
        const first = panel?.querySelector<HTMLElement>(FOCUSABLE);
        (first ?? panel)?.focus();

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                onClose();
                return;
            }
            if (event.key !== 'Tab' || !panel) return;
            const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
                (element) => element.offsetParent !== null,
            );
            if (focusables.length === 0) return;
            const firstEl = focusables[0];
            const lastEl = focusables[focusables.length - 1];
            if (event.shiftKey && document.activeElement === firstEl) {
                event.preventDefault();
                lastEl.focus();
            } else if (!event.shiftKey && document.activeElement === lastEl) {
                event.preventDefault();
                firstEl.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
            document.removeEventListener('keydown', onKeyDown, true);
            previousFocus.current?.focus?.();
        };
    }, [open, onClose]);

    if (!open) return null;

    // The wrapper must cover the whole viewport in every variant, otherwise the
    // backdrop only dims the panel itself (notably for the left drawer).
    const position =
        variant === 'full'
            ? 'inset-0 items-stretch justify-center sm:p-6'
            : variant === 'sheet'
                ? 'inset-x-0 bottom-0 items-end justify-center sm:inset-0 sm:items-center sm:p-6'
                : variant === 'drawer'
                    ? 'inset-0 items-stretch justify-start'
                    : 'inset-0 items-center justify-center p-4 sm:p-6';

    return createPortal(
        <div className={`fixed ${position} z-[100] flex`}>
            <div
                className="absolute inset-0 bg-black/45 ub-animate-fade"
                onClick={onClose}
                aria-hidden="true"
            />
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelledBy}
                tabIndex={-1}
                className={`relative z-10 flex max-h-full w-full flex-col overflow-hidden bg-ub-surface-raised text-ub-text shadow-ub-overlay outline-none ${
                    variant === 'sheet'
                        ? 'ub-sheet rounded-t-ub-xl sm:rounded-ub-xl'
                        : variant === 'full'
                            ? 'h-full rounded-none sm:rounded-ub-xl'
                            : variant === 'drawer'
                                ? 'h-full w-[86vw] max-w-[330px] rounded-none border-r border-ub-border sm:rounded-r-ub-xl'
                                : 'ub-dialog rounded-ub-xl'
                } ${className}`}
            >
                {children}
            </div>
        </div>,
        document.body,
    );
}

export function DialogHeader({
    id,
    title,
    subtitle,
    onClose,
    icon,
}: {
    id: string;
    title: string;
    subtitle?: string;
    onClose: () => void;
    icon?: IconName;
}) {
    return (
        <header className="flex items-start justify-between gap-4 border-b border-ub-border px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-start gap-3">
                {icon && (
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-ub-sm bg-ub-primary-soft text-ub-primary">
                        <Icon name={icon} size={17} />
                    </span>
                )}
                <div className="min-w-0">
                    <h2 id={id} className="font-ub-display text-lg font-semibold tracking-tight text-ub-text">
                        {title}
                    </h2>
                    {subtitle && <p className="mt-0.5 text-xs text-ub-muted">{subtitle}</p>}
                </div>
            </div>
            <IconButton label="Close" icon="close" onClick={onClose} className="-mr-1 -mt-1" />
        </header>
    );
}

// ---------------------------------------------------------------------------
// Feedback
// ---------------------------------------------------------------------------

export function Spinner({ size = 18, className = '' }: { size?: number; className?: string }) {
    return (
        <span
            aria-hidden="true"
            style={{ width: size, height: size }}
            className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
        />
    );
}

export function EmptyState({
    icon,
    title,
    body,
    action,
}: {
    icon: IconName;
    title: string;
    body?: string;
    action?: ReactNode;
}) {
    return (
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ub-surface-sunken text-ub-muted">
                <Icon name={icon} size={22} />
            </span>
            <div>
                <p className="text-sm font-semibold text-ub-text">{title}</p>
                {body && <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-ub-muted">{body}</p>}
            </div>
            {action}
        </div>
    );
}

export function Kbd({ children }: { children: ReactNode }) {
    return (
        <kbd className="rounded-[5px] border border-ub-border bg-ub-surface px-1.5 py-0.5 font-ub-mono text-[10px] text-ub-muted">
            {children}
        </kbd>
    );
}
