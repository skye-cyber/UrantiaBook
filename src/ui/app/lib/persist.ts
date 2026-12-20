/**
 * Cross-platform key/value persistence.
 *
 * - Tauri: `@tauri-apps/plugin-store` (the app data directory is resolved by
 *   the platform, which matters on Android where `~` is not the sandbox).
 * - Browser preview: `localStorage`.
 *
 * All app preferences, reading progress, history and highlights go through
 * this adapter so there is exactly one persistence story.
 */

import { isTauri } from './env';

type StoreLike = {
    get<T>(key: string): Promise<T | undefined>;
    set(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<boolean>;
    save(): Promise<void>;
};

let storePromise: Promise<StoreLike | null> | null = null;

async function getStore(): Promise<StoreLike | null> {
    if (!isTauri()) return null;
    if (!storePromise) {
        storePromise = import('@tauri-apps/plugin-store')
            .then((mod) => mod.load('ubook.json', { autoSave: 500 }))
            .catch((err) => {
                console.error('Failed to open the persistence store', err);
                return null;
            });
    }
    return storePromise;
}

export const STORAGE_KEYS = {
    settings: 'ubook.settings.v2',
    progress: 'ubook.progress.v2',
    history: 'ubook.history.v2',
    searchHistory: 'ubook.searchHistory.v2',
    highlights: 'ubook.highlights.v2',
    browserBookmarks: 'ubook.browser.bookmarks',
    browserFavourites: 'ubook.browser.favourites',
    browserNotes: 'ubook.browser.notes',
} as const;

export async function persistGet<T>(key: string): Promise<T | null> {
    try {
        const store = await getStore();
        if (store) {
            const value = await store.get<T>(key);
            return value ?? null;
        }
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : null;
    } catch (err) {
        console.error(`persistGet(${key}) failed`, err);
        return null;
    }
}

export async function persistSet(key: string, value: unknown): Promise<void> {
    try {
        const store = await getStore();
        if (store) {
            await store.set(key, value);
            return;
        }
        localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
        console.error(`persistSet(${key}) failed`, err);
    }
}

export async function persistRemove(key: string): Promise<void> {
    try {
        const store = await getStore();
        if (store) {
            await store.delete(key);
            return;
        }
        localStorage.removeItem(key);
    } catch (err) {
        console.error(`persistRemove(${key}) failed`, err);
    }
}

/** Force pending writes to disk (called when the app is backgrounded). */
export async function persistFlush(): Promise<void> {
    const store = await getStore();
    if (store) {
        try {
            await store.save();
        } catch (err) {
            console.error('persistFlush failed', err);
        }
    }
}
