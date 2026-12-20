/**
 * Reading progress and recently-read history.
 *
 * The stored reference is the stable identity of a place in the book; the
 * scroll ratio restores the visual position inside that section. Pixels are
 * deliberately not stored because font size, window size and platform all
 * change them.
 */

import type { Progress, ReadingEntry, SectionRef } from '../types';
import { persistGet, persistSet, STORAGE_KEYS } from './persist';
import { sameRef } from './book';

export const MAX_HISTORY = 20;

export async function loadProgress(): Promise<Progress | null> {
    const stored = await persistGet<Progress>(STORAGE_KEYS.progress);
    if (!stored || !stored.ref) return null;
    return {
        ref: stored.ref,
        scrollRatio: clamp01(stored.scrollRatio),
        updatedAt: stored.updatedAt ?? Date.now(),
    };
}

export async function saveProgress(ref: SectionRef, scrollRatio: number): Promise<Progress> {
    const progress: Progress = {
        ref,
        scrollRatio: clamp01(scrollRatio),
        updatedAt: Date.now(),
    };
    await persistSet(STORAGE_KEYS.progress, progress);
    return progress;
}

export async function loadHistory(): Promise<ReadingEntry[]> {
    const stored = await persistGet<ReadingEntry[]>(STORAGE_KEYS.history);
    return Array.isArray(stored)
        ? stored.filter((entry) => entry && typeof entry.partId === 'number')
        : [];
}

export function withVisit(history: ReadingEntry[], entry: ReadingEntry): ReadingEntry[] {
    const next = [
        { ...entry, updatedAt: Date.now() },
        ...history.filter((item) => !sameRef(item, entry)),
    ];
    return next.slice(0, MAX_HISTORY);
}

export async function saveHistory(history: ReadingEntry[]): Promise<void> {
    await persistSet(STORAGE_KEYS.history, history.slice(0, MAX_HISTORY));
}

function clamp01(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.min(1, Math.max(0, value));
}
