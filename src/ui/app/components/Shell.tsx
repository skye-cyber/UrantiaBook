/**
 * Application shell: responsive layout, navigation chrome and global overlays.
 *
 * Desktop: persistent sidebar + content column.
 * Mobile: top bar + bottom navigation, with the table of contents in a drawer.
 */

import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import type { View } from '../types';
import { useApp } from '../state/AppContext';
import { useAppHeight } from '../lib/hooks';
import { refProgress } from '../lib/book';
import { isMacPlatform } from '../lib/env';
import { BookTree } from './BookTree';
import { Icon, IconButton, Kbd, Modal, Spinner, type IconName } from './ui';
import { Toasts } from './Toasts';
import { ConfirmDialog } from './ConfirmDialog';

// Search (and the Lunr dependency) loads the first time it is opened.
// A failed chunk load must not take the reader down with it.
const SearchPalette = lazy(() =>
    import('./SearchPalette')
        .then((module) => ({ default: module.SearchPalette }))
        .catch((error) => {
            console.error('Search could not be loaded', error);
            return {
                default: () => (
                    <div
                        role="status"
                        className="fixed top-[calc(var(--safe-top)+10px)] left-1/2 z-[140] w-max max-w-[90vw] -translate-x-1/2 rounded-full bg-ub-text px-4 py-2 text-xs font-medium text-ub-bg shadow-ub-lg"
                    >
                        Search could not be loaded. Reopen the app to retry.
                    </div>
                ),
            };
        }),
);

export function BrandMark({ size = 26 }: { size?: number }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 32 32"
            aria-hidden="true"
            className="shrink-0 text-ub-primary"
        >
            <circle cx="16" cy="16" r="5.6" fill="currentColor" />
            <ellipse
                cx="16"
                cy="16"
                rx="13.6"
                ry="6.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.3"
                opacity="0.55"
                transform="rotate(-24 16 16)"
            />
            <circle cx="27" cy="9.6" r="1.9" fill="currentColor" />
        </svg>
    );
}

function Wordmark({ compact = false }: { compact?: boolean }) {
    return (
        <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark size={compact ? 22 : 26} />
            <div className="min-w-0 leading-tight">
                <p className="truncate font-ub-display text-[15px] font-semibold tracking-tight text-ub-text">
                    Urantia
                </p>
                {!compact && (
                    <p className="truncate text-[10px] font-medium tracking-[0.18em] text-ub-muted uppercase">
                        The Urantia Book
                    </p>
                )}
            </div>
        </div>
    );
}

const NAV_ITEMS: Array<{ view: 'home' | 'read' | 'saved' | 'settings'; label: string; icon: IconName }> = [
    { view: 'home', label: 'Home', icon: 'home' },
    { view: 'read', label: 'Read', icon: 'book' },
    { view: 'saved', label: 'Saved', icon: 'bookmark' },
    { view: 'settings', label: 'Settings', icon: 'settings' },
];

function isActive(current: View, target: (typeof NAV_ITEMS)[number]['view']): boolean {
    return current.name === target;
}

function Sidebar() {
    const { view, navigate, openSearch, progress } = useApp();
    return (
        <div className="flex h-full min-h-0 flex-col bg-ub-surface">
            <div className="px-5 pt-5 pb-4">
                <Wordmark />
            </div>

            <div className="px-3 pb-3">
                <button
                    onClick={() => openSearch()}
                    className="flex h-9 w-full items-center gap-2 rounded-ub-md border border-ub-border bg-ub-surface-raised px-3 text-left text-[12.5px] text-ub-muted transition-colors hover:border-ub-border-strong hover:text-ub-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ub-primary/60"
                >
                    <Icon name="search" size={15} />
                    <span className="flex-1 truncate">Search the book</span>
                    <Kbd>{isMacPlatform() ? '⌘K' : 'Ctrl K'}</Kbd>
                </button>
            </div>

            <nav aria-label="Primary" className="px-3">
                {NAV_ITEMS.map((item) => {
                    const active = isActive(view, item.view);
                    return (
                        <button
                            key={item.view}
                            onClick={() => navigate({ name: item.view } as View)}
                            aria-current={active ? 'page' : undefined}
                            className={`flex h-9 w-full items-center gap-2.5 rounded-ub-sm px-2.5 text-[13px] font-medium transition-colors ${
                                active
                                    ? 'bg-ub-primary-soft text-ub-primary'
                                    : 'text-ub-text-soft hover:bg-ub-surface-sunken hover:text-ub-text'
                            }`}
                        >
                            <Icon name={item.icon} size={16} />
                            {item.label}
                        </button>
                    );
                })}
            </nav>

            <div className="mt-5 flex min-h-0 flex-1 flex-col">
                <p className="px-5 pb-1 text-[10px] font-semibold tracking-[0.16em] text-ub-muted uppercase">
                    Contents
                </p>
                <BookTree />
            </div>

            <div className="border-t border-ub-border px-5 py-3">
                <div className="mb-1.5 flex items-center justify-between text-[10.5px] text-ub-muted">
                    <span>Reading progress</span>
                    <span className="font-ub-mono">
                        {progress ? `${Math.round(refProgress(progress.ref) * 100)}%` : '0%'}
                    </span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-ub-surface-sunken">
                    <div
                        className="h-full rounded-full bg-ub-accent transition-[width] duration-500"
                        style={{ width: `${progress ? Math.min(100, Math.max(0, refProgress(progress.ref) * 100)) : 0}%` }}
                    />
                </div>
            </div>
        </div>
    );
}

function TopBar() {
    const {
        view,
        current,
        openSearch,
        setTocOpen,
        isBookmarked,
        toggleBookmark,
    } = useApp();

    const ref = current;
    const bookmarked = ref ? isBookmarked(ref) : false;

    return (
        <header className="ub-pt-safe z-20 shrink-0 border-b border-ub-border bg-ub-surface/90 backdrop-blur">
            <div className="flex h-14 items-center gap-1.5 px-2 sm:px-4">
                <IconButton
                    label="Open contents"
                    icon="menu"
                    onClick={() => setTocOpen(true)}
                    className="lg:hidden"
                />
                <div className="min-w-0 flex-1 px-1">
                    {view.name === 'read' && current ? (
                        <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-ub-muted">
                            <span className="hidden truncate sm:inline">{current.partTitle}</span>
                            <Icon name="chevron-right" size={12} className="hidden shrink-0 sm:inline" />
                            <span className="truncate font-medium text-ub-text-soft">
                                {current.paperId === 0 ? 'Foreword' : current.paperTitle}
                            </span>
                            {current.sectionNumber > 0 && (
                                <>
                                    <Icon name="chevron-right" size={12} className="shrink-0" />
                                    <span className="truncate text-ub-muted">§ {current.sectionNumber}</span>
                                </>
                            )}
                        </div>
                    ) : (
                        <p className="truncate font-ub-display text-[15px] font-semibold text-ub-text">
                            {view.name === 'home'
                                ? 'The Urantia Book'
                                : view.name === 'saved'
                                    ? 'Saved'
                                    : view.name === 'read'
                                        ? 'Read'
                                        : 'Settings'}
                        </p>
                    )}
                </div>

                <IconButton label="Search the book" icon="search" onClick={() => openSearch()} />
                {view.name === 'read' && current && (
                    <IconButton
                        label={bookmarked ? 'Remove bookmark' : 'Bookmark this section'}
                        icon="bookmark"
                        active={bookmarked}
                        onClick={() => void toggleBookmark(current, current)}
                    />
                )}
            </div>
        </header>
    );
}

function BottomNav() {
    const { view, navigate } = useApp();
    return (
        <nav
            aria-label="Primary"
            className="ub-bottom-nav z-30 shrink-0 border-t border-ub-border bg-ub-surface lg:hidden"
        >
            <div className="grid h-14 grid-cols-4">
                {NAV_ITEMS.map((item) => {
                    const active = isActive(view, item.view);
                    return (
                        <button
                            key={item.view}
                            onClick={() => navigate({ name: item.view } as View)}
                            aria-current={active ? 'page' : undefined}
                            className={`relative flex min-h-11 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors active:bg-ub-surface-sunken ${
                                active ? 'text-ub-primary' : 'text-ub-muted hover:text-ub-text'
                            }`}
                        >
                            <Icon name={item.icon} size={19} strokeWidth={active ? 2 : 1.6} />
                            {item.label}
                            {active && (
                                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-ub-primary" />
                            )}
                        </button>
                    );
                })}
            </div>
        </nav>
    );
}

function TocDrawer() {
    const { tocOpen, setTocOpen } = useApp();
    return (
        <Modal
            open={tocOpen}
            onClose={() => setTocOpen(false)}
            variant="drawer"
            labelledBy="toc-title"
            className="ub-pl-safe pt-[var(--safe-top)] pb-[var(--safe-bottom)]"
        >
            <div className="flex items-center justify-between border-b border-ub-border px-4 py-3">
                <div>
                    <h2 id="toc-title" className="font-ub-display text-sm font-semibold text-ub-text">
                        Contents
                    </h2>
                    <p className="text-[10px] tracking-[0.14em] text-ub-muted uppercase">The Urantia Book</p>
                </div>
                <IconButton label="Close contents" icon="close" onClick={() => setTocOpen(false)} />
            </div>
            <BookTree onNavigate={() => setTocOpen(false)} />
        </Modal>
    );
}

function BootSplash() {
    return (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 bg-ub-bg">
            <BrandMark size={44} />
            <div className="text-center">
                <p className="font-ub-display text-lg font-semibold text-ub-text">The Urantia Book</p>
                <p className="mt-1 text-xs text-ub-muted">Opening your library…</p>
            </div>
            <Spinner size={18} className="text-ub-muted" />
        </div>
    );
}

function GlobalShortcuts() {
    const { openSearch, navigate } = useApp();
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            const mod = event.metaKey || event.ctrlKey;
            if (mod && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                openSearch();
            } else if (mod && event.key === ',') {
                event.preventDefault();
                navigate({ name: 'settings' });
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [openSearch, navigate]);
    return null;
}

export function Shell({ children }: { children: ReactNode }) {
    const { ready, settings, searchOpen, focusMode, view } = useApp();
    const zen = focusMode && view.name === 'read';
    useAppHeight();

    // The reader sets its own title when a section is shown.
    useEffect(() => {
        if (view.name === 'read') return;
        document.title =
            view.name === 'home'
                ? 'Urantia Book'
                : view.name === 'saved'
                    ? 'Saved · Urantia'
                    : 'Settings · Urantia';
    }, [view.name]);

    return (
        <div
            className="ub-app bg-ub-bg text-ub-text"
            data-reduced-motion={settings.appearance.reducedMotion ? 'true' : 'false'}
        >
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[200] focus:rounded-ub-sm focus:bg-ub-surface-raised focus:px-3 focus:py-2 focus:text-sm focus:text-ub-text focus:shadow-ub-md"
            >
                Skip to content
            </a>
            <GlobalShortcuts />
            {!ready ? (
                <BootSplash />
            ) : (
                <>
                    <div className="flex min-h-0 flex-1">
                        {!zen && (
                            <aside className="hidden w-[300px] shrink-0 border-r border-ub-border lg:block">
                                <Sidebar />
                            </aside>
                        )}
                        <div className="flex min-w-0 flex-1 flex-col">
                            {!zen && <TopBar />}
                            <main id="main-content" className="min-h-0 flex-1 overflow-hidden">
                                {children}
                            </main>
                        </div>
                    </div>
                    {!zen && <BottomNav />}
                </>
            )}
            {searchOpen && (
                <Suspense fallback={null}>
                    <SearchPalette />
                </Suspense>
            )}
            <TocDrawer />
            <Toasts />
            <ConfirmDialog />
        </div>
    );
}
