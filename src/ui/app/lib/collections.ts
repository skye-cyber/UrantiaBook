/**
 * Saved-item collections.
 *
 * Bookmarks, favourites and notes keep using the native Rust-backed file
 * formats so data stays compatible with older builds. In browser preview
 * mode the same operations are emulated with `localStorage`.
 *
 * Highlights have no native file format yet and are stored in the shared
 * key/value store on every platform.
 */

import type { CollectionItem, Highlight, NoteRecord } from '../types';
import { ubook } from '../../../common/ubook';
import { isTauri } from './env';
import { persistGet, persistSet, STORAGE_KEYS } from './persist';

export function itemKey(item: CollectionItem): string {
    return `${Number(item.part_id)}-${Number(item.paper_id)}-${Number(item.section_number)}`;
}

export function toRef(item: CollectionItem) {
    return {
        partId: Number(item.part_id),
        paperId: Number(item.paper_id),
        sectionNumber: Number(item.section_number),
    };
}

type ToggleOutcome = { added: boolean };

function toggleLocal(list: CollectionItem[], item: CollectionItem): { list: CollectionItem[]; added: boolean } {
    const key = itemKey(item);
    const exists = list.some((entry) => itemKey(entry) === key);
    if (exists) return { list: list.filter((entry) => itemKey(entry) !== key), added: false };
    return { list: [{ ...item, addedAt: new Date().toISOString() }, ...list], added: true };
}

export const bookmarksStore = {
    async readAll(): Promise<CollectionItem[]> {
        if (isTauri()) {
            const data = await ubook.bookmarks.readAll();
            return data ? (data.bookmark as CollectionItem[]) : [];
        }
        return (await persistGet<CollectionItem[]>(STORAGE_KEYS.browserBookmarks)) ?? [];
    },
    async toggle(item: CollectionItem): Promise<ToggleOutcome> {
        if (isTauri()) {
            const result = await ubook.bookmarks.toggle(item as never);
            return { added: result.task === 'add' };
        }
        const list = (await persistGet<CollectionItem[]>(STORAGE_KEYS.browserBookmarks)) ?? [];
        const outcome = toggleLocal(list, item);
        await persistSet(STORAGE_KEYS.browserBookmarks, outcome.list);
        return { added: outcome.added };
    },
};

export const favouritesStore = {
    async readAll(): Promise<CollectionItem[]> {
        if (isTauri()) {
            const data = await ubook.favourites.readAll();
            return data ? (data.fav as CollectionItem[]) : [];
        }
        return (await persistGet<CollectionItem[]>(STORAGE_KEYS.browserFavourites)) ?? [];
    },
    async toggle(item: CollectionItem): Promise<ToggleOutcome> {
        if (isTauri()) {
            const result = await ubook.favourites.toggle(item as never);
            return { added: result.task === 'add' };
        }
        const list = (await persistGet<CollectionItem[]>(STORAGE_KEYS.browserFavourites)) ?? [];
        const outcome = toggleLocal(list, item);
        await persistSet(STORAGE_KEYS.browserFavourites, outcome.list);
        return { added: outcome.added };
    },
};

export const notesStore = {
    async readAll(): Promise<NoteRecord[]> {
        if (isTauri()) {
            const data = await ubook.notes.readAll();
            return data ? (data.notes as NoteRecord[]) : [];
        }
        return (await persistGet<NoteRecord[]>(STORAGE_KEYS.browserNotes)) ?? [];
    },
    async save(note: NoteRecord): Promise<boolean> {
        if (isTauri()) return ubook.notes.save(note as never);
        const list = (await persistGet<NoteRecord[]>(STORAGE_KEYS.browserNotes)) ?? [];
        await persistSet(STORAGE_KEYS.browserNotes, [note, ...list]);
        return true;
    },
    async remove(timestamp: string): Promise<boolean> {
        if (isTauri()) return ubook.notes.delete(timestamp);
        const list = (await persistGet<NoteRecord[]>(STORAGE_KEYS.browserNotes)) ?? [];
        await persistSet(
            STORAGE_KEYS.browserNotes,
            list.filter((note) => note.timestamp !== timestamp),
        );
        return true;
    },
    async update(timestamp: string, patch: Partial<NoteRecord>): Promise<boolean> {
        if (isTauri()) return ubook.notes.update(timestamp, patch as never);
        const list = (await persistGet<NoteRecord[]>(STORAGE_KEYS.browserNotes)) ?? [];
        const next = list.map((note) =>
            note.timestamp === timestamp ? { ...note, ...patch, timestamp } : note,
        );
        await persistSet(STORAGE_KEYS.browserNotes, next);
        return true;
    },
};

export const highlightsStore = {
    async readAll(): Promise<Highlight[]> {
        return (await persistGet<Highlight[]>(STORAGE_KEYS.highlights)) ?? [];
    },
    async saveAll(highlights: Highlight[]): Promise<void> {
        await persistSet(STORAGE_KEYS.highlights, highlights);
    },
};
