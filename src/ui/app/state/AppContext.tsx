/**
 * Single application store.
 *
 * Owns settings, the current view, reading progress/history, saved items,
 * highlights, overlays and transient UI (toasts, confirmations). Replaces the
 * five ad-hoc stores of the legacy UI.
 */

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import type {
    CollectionItem,
    Highlight,
    NoteRecord,
    Progress,
    ReadingEntry,
    SavedTab,
    SectionLocation,
    SectionRef,
    Settings,
    View,
} from '../types';
import {
    applyTheme,
    DEFAULT_SETTINGS,
    loadSettings,
    normalizeSettings,
    saveSettings,
} from '../lib/settings';
import {
    loadHistory,
    loadProgress,
    MAX_HISTORY,
    saveHistory,
    saveProgress,
    withVisit,
} from '../lib/progress';
import {
    bookmarksStore,
    favouritesStore,
    highlightsStore,
    itemKey,
    notesStore,
} from '../lib/collections';
import { locationOf, resolveSection, sameRef } from '../lib/book';
import { persistFlush, persistGet, persistRemove, persistSet, STORAGE_KEYS } from '../lib/persist';
import { makeBackup, parseBackup, type BackupFile } from '../lib/backup';

export type ToastTone = 'info' | 'success' | 'error';

export interface Toast {
    id: number;
    message: string;
    tone: ToastTone;
}

export interface RestoreSummary {
    bookmarks: number;
    favourites: number;
    notes: number;
    highlights: number;
}

export interface ConfirmOptions {
    title?: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
}

interface ConfirmState extends ConfirmOptions {
    resolve: (ok: boolean) => void;
}

export interface PendingScroll {
    ratio: number;
    token: number;
    /** Optional paragraph reference to scroll to exactly (search jumps). */
    paragraph?: string;
}

interface AppContextValue {
    ready: boolean;
    settings: Settings;
    setSetting: <K extends keyof Settings>(section: K, patch: Partial<Settings[K]>) => void;
    resolvedTheme: 'light' | 'dark';

    view: View;
    navigate: (view: View) => void;

    current: SectionLocation | null;
    openSection: (
        ref: SectionRef,
        options?: { restoreScroll?: boolean; paragraph?: string },
    ) => Promise<void>;
    pendingScroll: PendingScroll | null;
    clearPendingScroll: () => void;

    progress: Progress | null;
    updateProgress: (ref: SectionRef, scrollRatio: number) => void;
    clearProgress: () => Promise<void>;
    history: ReadingEntry[];
    clearHistory: () => Promise<void>;
    clearSearchHistory: () => Promise<void>;

    /** Complete user-data snapshot for export/import. */
    buildBackup: () => BackupFile;
    restoreBackup: (raw: unknown) => Promise<RestoreSummary | null>;

    bookmarks: CollectionItem[];
    favourites: CollectionItem[];
    notes: NoteRecord[];
    highlights: Highlight[];
    isBookmarked: (ref: SectionRef) => boolean;
    isFavourite: (ref: SectionRef) => boolean;
    toggleBookmark: (ref: SectionRef, meta?: Partial<SectionLocation>) => Promise<void>;
    toggleFavourite: (ref: SectionRef, meta?: Partial<SectionLocation>) => Promise<void>;
    addNote: (note: NoteRecord) => Promise<boolean>;
    updateNote: (timestamp: string, patch: Partial<NoteRecord>) => Promise<void>;
    deleteNote: (timestamp: string) => Promise<void>;
    addHighlight: (
        highlight: Omit<Highlight, 'id' | 'createdAt'>,
    ) => Promise<void>;
    removeHighlight: (id: string) => Promise<void>;

    searchOpen: boolean;
    searchSeed: string;
    openSearch: (seed?: string) => void;
    closeSearch: () => void;
    searchHistory: string[];
    rememberSearch: (query: string) => void;

    tocOpen: boolean;
    setTocOpen: (open: boolean) => void;

    /** Distraction-free reading: hides navigation chrome. */
    focusMode: boolean;
    setFocusMode: (enabled: boolean) => void;

    savedTab: SavedTab;
    setSavedTab: (tab: SavedTab) => void;

    toasts: Toast[];
    toast: (message: string, tone?: ToastTone) => void;
    dismissToast: (id: number) => void;

    confirmState: ConfirmState | null;
    confirm: (options: ConfirmOptions) => Promise<boolean>;
    resolveConfirm: (ok: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
    const ctx = useContext(AppContext);
    if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
    return ctx;
}

export function AppProvider({ children }: { children: ReactNode }) {
    const [ready, setReady] = useState(false);
    const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
    const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');
    const [view, setView] = useState<View>({ name: 'home' });
    const [current, setCurrent] = useState<SectionLocation | null>(null);
    const [pendingScroll, setPendingScroll] = useState<PendingScroll | null>(null);
    const [progress, setProgress] = useState<Progress | null>(null);
    const [history, setHistory] = useState<ReadingEntry[]>([]);
    const [bookmarks, setBookmarks] = useState<CollectionItem[]>([]);
    const [favourites, setFavourites] = useState<CollectionItem[]>([]);
    const [notes, setNotes] = useState<NoteRecord[]>([]);
    const [highlights, setHighlights] = useState<Highlight[]>([]);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchSeed, setSearchSeed] = useState('');
    const [searchHistory, setSearchHistory] = useState<string[]>([]);
    const [tocOpen, setTocOpen] = useState(false);
    const [focusMode, setFocusMode] = useState(false);
    const [savedTab, setSavedTab] = useState<SavedTab>('bookmarks');
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    const progressRef = useRef<Progress | null>(progress);
    progressRef.current = progress;
    const historyRef = useRef(history);
    historyRef.current = history;
    const highlightsRef = useRef(highlights);
    highlightsRef.current = highlights;
    const confirmRef = useRef<ConfirmState | null>(null);
    const toastId = useRef(0);
    const progressTimer = useRef<number | undefined>(undefined);

    // ---- boot -----------------------------------------------------------
    useEffect(() => {
        let cancelled = false;
        (async () => {
            const [
                loadedSettings,
                savedProgress,
                savedHistory,
                savedBookmarks,
                savedFavourites,
                savedNotes,
                savedHighlights,
                savedSearchHistory,
            ] = await Promise.all([
                loadSettings(),
                loadProgress(),
                loadHistory(),
                bookmarksStore.readAll(),
                favouritesStore.readAll(),
                notesStore.readAll(),
                highlightsStore.readAll(),
                persistGet<string[]>(STORAGE_KEYS.searchHistory),
            ]);
            if (cancelled) return;

            setSettings(loadedSettings);
            applyTheme(loadedSettings.appearance.theme);
            setResolvedTheme(
                document.documentElement.classList.contains('dark') ? 'dark' : 'light',
            );
            setProgress(savedProgress);
            setHistory(savedHistory);
            setBookmarks(savedBookmarks);
            setFavourites(savedFavourites);
            setNotes(savedNotes);
            setHighlights(savedHighlights);
            setSearchHistory(Array.isArray(savedSearchHistory) ? savedSearchHistory : []);

            // Resume exactly where the reader left off on the previous run.
            if (savedProgress) {
                const located = await resolveSection(savedProgress.ref);
                if (located && !cancelled) {
                    const location = locationOf(located.part, located.paper, located.section);
                    setCurrent(location);
                    setView({ name: 'read' });
                    setPendingScroll({ ratio: savedProgress.scrollRatio, token: Date.now() });

                    const resumedHistory = withVisit(savedHistory, {
                        ...location,
                        updatedAt: Date.now(),
                    });
                    historyRef.current = resumedHistory;
                    setHistory(resumedHistory);
                    void saveHistory(resumedHistory);
                }
            }
            if (!cancelled) setReady(true);
        })().catch((err) => {
            console.error('App boot failed', err);
            if (!cancelled) setReady(true);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    // ---- theme ----------------------------------------------------------
    useEffect(() => {
        const resolved = applyTheme(settings.appearance.theme);
        setResolvedTheme(resolved);
        if (settings.appearance.theme !== 'system') return;
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = () => {
            setResolvedTheme(applyTheme('system'));
        };
        media.addEventListener('change', onChange);
        return () => media.removeEventListener('change', onChange);
    }, [settings.appearance.theme]);

    // ---- persistence safety net ----------------------------------------
    useEffect(() => {
        const flush = () => {
            const latest = progressRef.current;
            if (latest) void saveProgress(latest.ref, latest.scrollRatio);
            void persistFlush();
        };
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') flush();
        };
        window.addEventListener('pagehide', flush);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            window.removeEventListener('pagehide', flush);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, []);

    // ---- settings -------------------------------------------------------
    const setSetting = useCallback(
        <K extends keyof Settings>(section: K, patch: Partial<Settings[K]>) => {
            const previous = settingsRef.current;
            const next: Settings = {
                ...previous,
                [section]: { ...previous[section], ...patch },
            };
            settingsRef.current = next;
            setSettings(next);
            void saveSettings(next);
            if (section === 'appearance' && 'theme' in patch) {
                setResolvedTheme(applyTheme(next.appearance.theme));
            }
        },
        [],
    );

    // ---- navigation -----------------------------------------------------
    const navigate = useCallback((next: View) => {
        setView(next);
        if (next.name === 'saved' && next.tab) setSavedTab(next.tab);
    }, []);

    const openSection = useCallback(
        async (
            ref: SectionRef,
            options: { restoreScroll?: boolean; paragraph?: string } = {},
        ) => {
            const located = await resolveSection(ref);
            if (!located) {
                pushToast('Could not open that section', 'error');
                return;
            }
            const location = locationOf(located.part, located.paper, located.section);
            setCurrent(location);
            setView({ name: 'read' });
            setTocOpen(false);
            setSearchOpen(false);

            const restoredRatio =
                options.restoreScroll && progressRef.current && sameRef(progressRef.current.ref, ref)
                    ? progressRef.current.scrollRatio
                    : 0;
            setPendingScroll({
                ratio: restoredRatio,
                token: Date.now(),
                paragraph: options.paragraph,
            });

            const entry: ReadingEntry = { ...location, updatedAt: Date.now() };
            const nextHistory = withVisit(historyRef.current, entry);
            historyRef.current = nextHistory;
            setHistory(nextHistory);
            void saveHistory(nextHistory);

            document.title = `${location.sectionTitle} · Urantia`;
        },
        [],
    );

    const clearPendingScroll = useCallback(() => setPendingScroll(null), []);

    const updateProgress = useCallback((ref: SectionRef, scrollRatio: number) => {
        const next: Progress = { ref, scrollRatio, updatedAt: Date.now() };
        progressRef.current = next;
        setProgress(next);
        window.clearTimeout(progressTimer.current);
        progressTimer.current = window.setTimeout(() => {
            void saveProgress(ref, scrollRatio);
        }, 600);
    }, []);

    const clearProgress = useCallback(async () => {
        await persistRemove(STORAGE_KEYS.progress);
        progressRef.current = null;
        setProgress(null);
    }, []);

    const clearHistory = useCallback(async () => {
        await persistRemove(STORAGE_KEYS.history);
        historyRef.current = [];
        setHistory([]);
    }, []);

    const clearSearchHistory = useCallback(async () => {
        await persistRemove(STORAGE_KEYS.searchHistory);
        setSearchHistory([]);
    }, []);

    // ---- saved items ----------------------------------------------------
    const isBookmarked = useCallback(
        (ref: SectionRef) =>
            bookmarks.some(
                (item) =>
                    Number(item.part_id) === ref.partId &&
                    Number(item.paper_id) === ref.paperId &&
                    Number(item.section_number) === ref.sectionNumber,
            ),
        [bookmarks],
    );

    const isFavourite = useCallback(
        (ref: SectionRef) =>
            favourites.some(
                (item) =>
                    Number(item.part_id) === ref.partId &&
                    Number(item.paper_id) === ref.paperId &&
                    Number(item.section_number) === ref.sectionNumber,
            ),
        [favourites],
    );

    const toggleBookmark = useCallback(
        async (ref: SectionRef, meta?: Partial<SectionLocation>) => {
            const item: CollectionItem = {
                part_id: ref.partId,
                paper_id: ref.paperId,
                section_number: ref.sectionNumber,
                section_title: meta?.sectionTitle,
                part_name: meta?.partTitle,
            };
            try {
                const { added } = await bookmarksStore.toggle(item);
                const key = itemKey(item);
                setBookmarks((prev) =>
                    added
                        ? [{ ...item, addedAt: new Date().toISOString() }, ...prev.filter((x) => itemKey(x) !== key)]
                        : prev.filter((x) => itemKey(x) !== key),
                );
                pushToast(added ? 'Bookmarked' : 'Bookmark removed', 'success');
            } catch {
                pushToast('Could not update bookmark', 'error');
            }
        },
        [],
    );

    const toggleFavourite = useCallback(
        async (ref: SectionRef, meta?: Partial<SectionLocation>) => {
            const item: CollectionItem = {
                part_id: ref.partId,
                paper_id: ref.paperId,
                section_number: ref.sectionNumber,
                section_title: meta?.sectionTitle,
                part_name: meta?.partTitle,
            };
            try {
                const { added } = await favouritesStore.toggle(item);
                const key = itemKey(item);
                setFavourites((prev) =>
                    added
                        ? [{ ...item, addedAt: new Date().toISOString() }, ...prev.filter((x) => itemKey(x) !== key)]
                        : prev.filter((x) => itemKey(x) !== key),
                );
                pushToast(added ? 'Added to favourites' : 'Removed from favourites', 'success');
            } catch {
                pushToast('Could not update favourites', 'error');
            }
        },
        [],
    );

    const addNote = useCallback(async (note: NoteRecord) => {
        const ok = await notesStore.save(note);
        if (ok) {
            setNotes((prev) => [note, ...prev]);
            pushToast('Note saved', 'success');
        } else {
            pushToast('Could not save note', 'error');
        }
        return ok;
    }, []);

    const updateNote = useCallback(async (timestamp: string, patch: Partial<NoteRecord>) => {
        const ok = await notesStore.update(timestamp, patch);
        if (ok) {
            setNotes((prev) =>
                prev.map((note) =>
                    note.timestamp === timestamp ? { ...note, ...patch, timestamp } : note,
                ),
            );
            pushToast('Note updated', 'success');
        } else {
            pushToast('Could not update note', 'error');
        }
    }, []);

    const deleteNote = useCallback(async (timestamp: string) => {
        const ok = await notesStore.remove(timestamp);
        if (ok) {
            setNotes((prev) => prev.filter((note) => note.timestamp !== timestamp));
            pushToast('Note deleted', 'success');
        } else {
            pushToast('Could not delete note', 'error');
        }
    }, []);

    const addHighlight = useCallback(
        async (input: Omit<Highlight, 'id' | 'createdAt'>) => {
            const highlight: Highlight = {
                ...input,
                id:
                    typeof crypto !== 'undefined' && 'randomUUID' in crypto
                        ? crypto.randomUUID()
                        : `hl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                createdAt: Date.now(),
            };
            const next = [...highlightsRef.current, highlight];
            highlightsRef.current = next;
            setHighlights(next);
            await highlightsStore.saveAll(next);
            pushToast('Highlight saved', 'success');
        },
        [],
    );

    const removeHighlight = useCallback(async (id: string) => {
        const next = highlightsRef.current.filter((item) => item.id !== id);
        highlightsRef.current = next;
        setHighlights(next);
        await highlightsStore.saveAll(next);
        pushToast('Highlight removed', 'info');
    }, []);

    // ---- backup & restore ------------------------------------------------
    const buildBackup = useCallback(
        () =>
            makeBackup({
                settings: settingsRef.current,
                progress: progressRef.current,
                history: historyRef.current,
                searchHistory,
                highlights: highlightsRef.current,
                bookmarks,
                favourites,
                notes,
            }),
        [searchHistory, bookmarks, favourites, notes],
    );

    const restoreBackup = useCallback(
        async (raw: unknown): Promise<RestoreSummary | null> => {
            const backup = parseBackup(raw);
            if (!backup) return null;
            const { data } = backup;

            if (data.settings) {
                const normalized = normalizeSettings(data.settings);
                setSetting('appearance', normalized.appearance);
                setSetting('reader', normalized.reader);
                setSetting('search', normalized.search);
                setSetting('audio', normalized.audio);
            }

            if (data.progress?.ref) {
                progressRef.current = data.progress;
                setProgress(data.progress);
                await saveProgress(data.progress.ref, data.progress.scrollRatio ?? 0);
            }

            if (data.history.length > 0) {
                const nextHistory = data.history.slice(0, MAX_HISTORY);
                historyRef.current = nextHistory;
                setHistory(nextHistory);
                await saveHistory(nextHistory);
            }

            if (data.searchHistory.length > 0) {
                const nextSearch = data.searchHistory.slice(0, 12);
                setSearchHistory(nextSearch);
                await persistSet(STORAGE_KEYS.searchHistory, nextSearch);
            }

            let highlightsAdded = 0;
            if (data.highlights.length > 0) {
                const merged = [...highlightsRef.current];
                const ids = new Set(merged.map((item) => item.id));
                for (const highlight of data.highlights) {
                    if (ids.has(highlight.id)) continue;
                    merged.push(highlight);
                    ids.add(highlight.id);
                    highlightsAdded += 1;
                }
                highlightsRef.current = merged;
                setHighlights(merged);
                await highlightsStore.saveAll(merged);
            }

            let notesAdded = 0;
            const existingNotes = new Set((await notesStore.readAll()).map((note) => note.timestamp));
            for (const note of data.notes) {
                if (existingNotes.has(note.timestamp)) continue;
                if (await notesStore.save(note)) {
                    existingNotes.add(note.timestamp);
                    notesAdded += 1;
                }
            }
            if (notesAdded > 0) setNotes(await notesStore.readAll());

            const addMissing = async (
                store: {
                    readAll: () => Promise<CollectionItem[]>;
                    toggle: (item: CollectionItem) => Promise<{ added: boolean }>;
                },
                items: CollectionItem[],
            ): Promise<number> => {
                const existing = new Set((await store.readAll()).map(itemKey));
                let added = 0;
                for (const item of items) {
                    if (existing.has(itemKey(item))) continue;
                    const outcome = await store.toggle(item);
                    if (outcome.added) {
                        existing.add(itemKey(item));
                        added += 1;
                    }
                }
                return added;
            };

            const bookmarksAdded = await addMissing(bookmarksStore, data.bookmarks);
            if (bookmarksAdded > 0) setBookmarks(await bookmarksStore.readAll());

            const favouritesAdded = await addMissing(favouritesStore, data.favourites);
            if (favouritesAdded > 0) setFavourites(await favouritesStore.readAll());

            return {
                bookmarks: bookmarksAdded,
                favourites: favouritesAdded,
                notes: notesAdded,
                highlights: highlightsAdded,
            };
        },
        [setSetting],
    );

    // ---- overlays -------------------------------------------------------
    const openSearch = useCallback((seed = '') => {
        setSearchSeed(seed);
        setSearchOpen(true);
    }, []);

    const closeSearch = useCallback(() => setSearchOpen(false), []);

    const rememberSearch = useCallback(
        (query: string) => {
            const value = query.trim();
            if (!value || !settingsRef.current.search.saveHistory) return;
            setSearchHistory((prev) => {
                const next = [value, ...prev.filter((item) => item !== value)].slice(0, 12);
                void persistSet(STORAGE_KEYS.searchHistory, next);
                return next;
            });
        },
        [],
    );

    const pushToast = useCallback((message: string, tone: ToastTone = 'info') => {
        const id = ++toastId.current;
        setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
        window.setTimeout(() => {
            setToasts((prev) => prev.filter((item) => item.id !== id));
        }, 3200);
    }, []);

    const dismissToast = useCallback((id: number) => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
    }, []);

    const confirm = useCallback(
        (options: ConfirmOptions) =>
            new Promise<boolean>((resolve) => {
                const next = { ...options, resolve };
                confirmRef.current = next;
                setConfirmState(next);
            }),
        [],
    );

    const resolveConfirm = useCallback((ok: boolean) => {
        confirmRef.current?.resolve(ok);
        confirmRef.current = null;
        setConfirmState(null);
    }, []);

    const value = useMemo<AppContextValue>(
        () => ({
            ready,
            settings,
            setSetting,
            resolvedTheme,
            view,
            navigate,
            current,
            openSection,
            pendingScroll,
            clearPendingScroll,
            progress,
            updateProgress,
            clearProgress,
            history,
            clearHistory,
            clearSearchHistory,
            buildBackup,
            restoreBackup,
            bookmarks,
            favourites,
            notes,
            highlights,
            isBookmarked,
            isFavourite,
            toggleBookmark,
            toggleFavourite,
            addNote,
            updateNote,
            deleteNote,
            addHighlight,
            removeHighlight,
            searchOpen,
            searchSeed,
            openSearch,
            closeSearch,
            searchHistory,
            rememberSearch,
            tocOpen,
            setTocOpen,
            focusMode,
            setFocusMode,
            savedTab,
            setSavedTab,
            toasts,
            toast: pushToast,
            dismissToast,
            confirmState,
            confirm,
            resolveConfirm,
        }),
        [
            ready,
            settings,
            setSetting,
            resolvedTheme,
            view,
            navigate,
            current,
            openSection,
            pendingScroll,
            clearPendingScroll,
            progress,
            updateProgress,
            clearProgress,
            history,
            clearHistory,
            clearSearchHistory,
            buildBackup,
            restoreBackup,
            bookmarks,
            favourites,
            notes,
            highlights,
            isBookmarked,
            isFavourite,
            toggleBookmark,
            toggleFavourite,
            addNote,
            updateNote,
            deleteNote,
            addHighlight,
            removeHighlight,
            searchOpen,
            searchSeed,
            openSearch,
            closeSearch,
            searchHistory,
            rememberSearch,
            tocOpen,
            setTocOpen,
            focusMode,
            setFocusMode,
            savedTab,
            setSavedTab,
            toasts,
            pushToast,
            dismissToast,
            confirmState,
            confirm,
            resolveConfirm,
        ],
    );

    return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// Context identity cannot survive a partial hot update: consumers would keep
// the old context object and crash with "useApp must be used inside
// <AppProvider>". Force a full reload when this module changes in dev.
if (import.meta.hot) {
    import.meta.hot.accept(() => {
        import.meta.hot?.invalidate();
    });
}
