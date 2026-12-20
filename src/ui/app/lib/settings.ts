/**
 * Application settings: defaults, migration from the legacy settings file,
 * persistence and theme application.
 */

import type { Settings, ThemeMode } from '../types';
import { persistGet, persistSet, STORAGE_KEYS } from './persist';
import { isTauri, prefersDark, prefersReducedMotion } from './env';
import { ubook } from '../../../common/ubook';

export const DEFAULT_SETTINGS: Settings = {
    appearance: {
        theme: 'system',
        reducedMotion: false,
    },
    reader: {
        fontSize: 19,
        lineHeight: 1.75,
        fontFamily: 'serif',
        justifyText: false,
        theme: 'paper',
        maxWidth: 68,
    },
    search: {
        defaultMode: 'text',
        saveHistory: true,
    },
    audio: {
        speed: 0.9,
    },
};

const THEME_MODES: ThemeMode[] = ['light', 'dark', 'system'];
const READING_THEMES = ['paper', 'sepia', 'night', 'ink'];

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function mergeSection<T extends Record<string, unknown>>(defaults: T, saved: unknown): T {
    if (!saved || typeof saved !== 'object') return defaults;
    const out = { ...defaults } as Record<string, unknown>;
    for (const key of Object.keys(defaults)) {
        if (key in (saved as Record<string, unknown>)) {
            out[key] = (saved as Record<string, unknown>)[key];
        }
    }
    return out as T;
}

/**
 * Merge a (possibly legacy) settings blob into defaults, coercing values the
 * UI depends on. Unknown keys are dropped so the stored shape stays clean.
 */
export function normalizeSettings(saved: unknown): Settings {
    const raw = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
    const appearance = mergeSection(DEFAULT_SETTINGS.appearance, raw.appearance);
    const reader = mergeSection(DEFAULT_SETTINGS.reader, raw.reader);
    const search = mergeSection(DEFAULT_SETTINGS.search, raw.search);
    const audio = mergeSection(DEFAULT_SETTINGS.audio, raw.audio);

    return {
        appearance: {
            theme: THEME_MODES.includes(appearance.theme as ThemeMode)
                ? (appearance.theme as ThemeMode)
                : DEFAULT_SETTINGS.appearance.theme,
            reducedMotion: Boolean(appearance.reducedMotion),
        },
        reader: {
            fontSize: clampNumber(reader.fontSize, 15, 30, DEFAULT_SETTINGS.reader.fontSize),
            lineHeight: clampNumber(reader.lineHeight, 1.4, 2.2, DEFAULT_SETTINGS.reader.lineHeight),
            fontFamily: reader.fontFamily === 'sans' ? 'sans' : 'serif',
            justifyText: Boolean(reader.justifyText),
            theme: READING_THEMES.includes(reader.theme as string)
                ? (reader.theme as Settings['reader']['theme'])
                : DEFAULT_SETTINGS.reader.theme,
            maxWidth: clampNumber(reader.maxWidth, 50, 90, DEFAULT_SETTINGS.reader.maxWidth),
        },
        search: {
            defaultMode: search.defaultMode === 'titles' ? 'titles' : 'text',
            saveHistory: search.saveHistory !== false,
        },
        audio: {
            speed: clampNumber(audio.speed, 0.5, 2, DEFAULT_SETTINGS.audio.speed),
        },
    };
}

export async function loadSettings(): Promise<Settings> {
    const stored = await persistGet<Settings>(STORAGE_KEYS.settings);
    if (stored) return normalizeSettings(stored);

    // One-time migration: the legacy app stored settings in
    // ~/.UBook/config/user-settings.json. Read it where that path is valid
    // (desktop Tauri) and keep whatever the new shape understands.
    if (isTauri()) {
        try {
            const homedir = await ubook.fs.homedir();
            const legacyPath = ubook.fs.join(homedir, '.UBook', 'config', 'user-settings.json');
            if (await ubook.fs.exists(legacyPath)) {
                const legacy = await ubook.fs.read(legacyPath);
                if (legacy) {
                    const migrated = normalizeSettings(legacy);
                    await persistSet(STORAGE_KEYS.settings, migrated);
                    return migrated;
                }
            }
        } catch {
            // Missing or unreadable legacy file: keep defaults.
        }
    }

    return DEFAULT_SETTINGS;
}

export async function saveSettings(settings: Settings): Promise<void> {
    await persistSet(STORAGE_KEYS.settings, settings);
}

export function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
    if (mode === 'system') return prefersDark() ? 'dark' : 'light';
    return mode;
}

/** Apply the app theme to the document (class + colour-scheme + status bar). */
export function applyTheme(mode: ThemeMode): 'light' | 'dark' {
    const resolved = resolveTheme(mode);
    const root = document.documentElement;
    root.classList.toggle('dark', resolved === 'dark');
    root.style.colorScheme = resolved;

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
        meta.setAttribute('content', resolved === 'dark' ? '#0F1117' : '#F5F1E8');
    }
    return resolved;
}

export function effectiveReducedMotion(settings: Settings): boolean {
    return settings.appearance.reducedMotion || prefersReducedMotion();
}
