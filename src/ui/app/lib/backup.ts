/**
 * Full user-data backup format.
 *
 * A backup is a single versioned JSON document containing every piece of
 * state a reader would miss on a new device: settings, reading position,
 * recently-read history, search history, highlights, bookmarks, favourites
 * and notes.
 */

import type {
    CollectionItem,
    Highlight,
    NoteRecord,
    Progress,
    ReadingEntry,
    Settings,
} from '../types';

export const BACKUP_FORMAT = 'ubook-backup';
export const BACKUP_VERSION = 1;

export interface BackupData {
    settings: Settings;
    progress: Progress | null;
    history: ReadingEntry[];
    searchHistory: string[];
    highlights: Highlight[];
    bookmarks: CollectionItem[];
    favourites: CollectionItem[];
    notes: NoteRecord[];
}

export interface BackupFile {
    format: typeof BACKUP_FORMAT;
    version: number;
    app: string;
    exportedAt: string;
    data: BackupData;
}

export function makeBackup(data: BackupData): BackupFile {
    return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        app: 'UrantiaBook',
        exportedAt: new Date().toISOString(),
        data,
    };
}

/**
 * Validate an untrusted parsed JSON value. Returns null when the document is
 * not a backup this version understands; unknown/malformed entries inside a
 * valid backup are dropped rather than trusted.
 */
export function parseBackup(raw: unknown): BackupFile | null {
    if (!raw || typeof raw !== 'object') return null;
    const value = raw as Record<string, unknown>;
    if (value.format !== BACKUP_FORMAT || value.version !== BACKUP_VERSION) return null;

    const data = value.data as Record<string, unknown> | undefined;
    if (!data || typeof data !== 'object') return null;

    const array = <T,>(input: unknown): T[] => (Array.isArray(input) ? (input as T[]) : []);

    // A position is only usable if its reference is numeric.
    const rawProgress = data.progress as Progress | undefined;
    const progress =
        rawProgress?.ref &&
        typeof rawProgress.ref.partId === 'number' &&
        typeof rawProgress.ref.paperId === 'number' &&
        typeof rawProgress.ref.sectionNumber === 'number'
            ? {
                  ref: rawProgress.ref,
                  scrollRatio: Number(rawProgress.scrollRatio) || 0,
                  updatedAt: Number(rawProgress.updatedAt) || Date.now(),
              }
            : null;

    return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        app: typeof value.app === 'string' ? value.app : 'UrantiaBook',
        exportedAt: typeof value.exportedAt === 'string' ? value.exportedAt : new Date().toISOString(),
        data: {
            settings: data.settings as Settings,
            progress,
            history: array<ReadingEntry>(data.history).filter(
                (entry) => entry && typeof entry.partId === 'number',
            ),
            searchHistory: array<string>(data.searchHistory).filter(
                (item) => typeof item === 'string',
            ),
            highlights: array<Highlight>(data.highlights).filter(
                (item) => item && typeof item.id === 'string' && item.ref,
            ),
            bookmarks: array<CollectionItem>(data.bookmarks).filter(
                (item) => item && item.part_id !== undefined,
            ),
            favourites: array<CollectionItem>(data.favourites).filter(
                (item) => item && item.part_id !== undefined,
            ),
            notes: array<NoteRecord>(data.notes).filter(
                (note) => note && typeof note.timestamp === 'string',
            ),
        },
    };
}
