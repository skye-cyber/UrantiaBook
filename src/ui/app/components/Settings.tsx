/**
 * Settings: appearance, reading, search, audio, data and about.
 * Every control is wired to the single settings store.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../state/AppContext';
import { DEFAULT_SETTINGS, normalizeSettings } from '../lib/settings';
import { isTauri } from '../lib/env';
import { ubook } from '../../../common/ubook';
import {
    Button,
    Icon,
    Range,
    Segmented,
    Select,
    Switch,
    type IconName,
} from './ui';
import { ReadingThemePicker } from './TypographyMenu';
import { BrandMark } from './Shell';

const REPO_URL = 'https://github.com/skye-cyber/UrantiaBook';

function openExternal(url: string) {
    if (isTauri()) {
        void import('@tauri-apps/plugin-opener')
            .then((mod) => mod.openUrl(url))
            .catch(() => {});
    } else {
        window.open(url, '_blank', 'noopener,noreferrer');
    }
}

function SettingsSection({
    title,
    icon,
    description,
    children,
}: {
    title: string;
    icon: IconName;
    description?: string;
    children: ReactNode;
}) {
    return (
        <section className="py-5 first:pt-5 last:pb-6">
            <h2 className="flex items-center gap-2 text-[10.5px] font-semibold tracking-[0.16em] text-ub-muted uppercase">
                <Icon name={icon} size={13} />
                {title}
            </h2>
            {description && <p className="mt-1 text-[11px] text-ub-muted">{description}</p>}
            <div className="mt-2.5">{children}</div>
        </section>
    );
}

function DataRow({
    label,
    value,
    action,
    onAction,
    disabled,
}: {
    label: string;
    value: string;
    action: string;
    onAction: () => void;
    disabled?: boolean;
}) {
    return (
        <div className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
                <p className="text-sm font-medium text-ub-text">{label}</p>
                <p className="truncate text-[11px] text-ub-muted">{value}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={onAction} disabled={disabled}>
                {action}
            </Button>
        </div>
    );
}

export function Settings() {
    const {
        settings,
        setSetting,
        confirm,
        toast,
        progress,
        history,
        searchHistory,
        clearProgress,
        clearHistory,
        clearSearchHistory,
        buildBackup,
        restoreBackup,
    } = useApp();

    const [version, setVersion] = useState('dev');
    const [ttsEngine, setTtsEngine] = useState('');
    const [testingVoice, setTestingVoice] = useState(false);
    const importRef = useRef<HTMLInputElement>(null);
    const backupInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!isTauri()) return;
        void ubook.system
            .appVersion()
            .then(setVersion)
            .catch(() => {});
        void ubook.config
            .read()
            .then((config) => {
                setTtsEngine(
                    config?.tts?.defaultEngine?.name || config?.tts?.engine || 'System engine',
                );
            })
            .catch(() => {});
    }, []);

    const filename = `ubook-settings-${new Date().toISOString().slice(0, 10)}.json`;

    const applyImported = (parsed: unknown) => {
        const normalized = normalizeSettings(parsed);
        setSetting('appearance', normalized.appearance);
        setSetting('reader', normalized.reader);
        setSetting('search', normalized.search);
        setSetting('audio', normalized.audio);
        toast('Settings imported', 'success');
    };

    const exportSettings = async () => {
        const json = JSON.stringify(settings, null, 2);
        if (isTauri()) {
            try {
                const { save } = await import('@tauri-apps/plugin-dialog');
                const path = await save({
                    defaultPath: filename,
                    filters: [{ name: 'JSON', extensions: ['json'] }],
                });
                if (!path) return;
                await ubook.fs.write(path, json);
                toast('Settings exported', 'success');
            } catch {
                toast('Could not export settings', 'error');
            }
            return;
        }
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        URL.revokeObjectURL(url);
        toast('Settings exported', 'success');
    };

    const importFromFile = async (file: File) => {
        try {
            applyImported(JSON.parse(await file.text()));
        } catch {
            toast('That file is not a valid settings export', 'error');
        }
    };

    const importFromDialog = async () => {
        try {
            const { open } = await import('@tauri-apps/plugin-dialog');
            const path = await open({
                multiple: false,
                filters: [{ name: 'JSON', extensions: ['json'] }],
            });
            if (!path || Array.isArray(path)) return;
            const parsed = await ubook.fs.read(path);
            if (parsed === false) {
                toast('Could not read that file', 'error');
                return;
            }
            applyImported(parsed);
        } catch {
            toast('That file is not a valid settings export', 'error');
        }
    };

    // ---- full backup & restore -----------------------------------------
    const exportBackup = async () => {
        const json = JSON.stringify(buildBackup(), null, 2);
        const name = `ubook-backup-${new Date().toISOString().slice(0, 10)}.json`;
        if (isTauri()) {
            try {
                const { save } = await import('@tauri-apps/plugin-dialog');
                const path = await save({
                    defaultPath: name,
                    filters: [{ name: 'UBook backup', extensions: ['json'] }],
                });
                if (!path) return;
                await ubook.fs.write(path, json);
                toast('Backup saved', 'success');
            } catch {
                toast('Could not save the backup', 'error');
            }
            return;
        }
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = name;
        anchor.click();
        URL.revokeObjectURL(url);
        toast('Backup downloaded', 'success');
    };

    const applyBackup = async (raw: unknown) => {
        const ok = await confirm({
            title: 'Restore this backup?',
            message:
                'Saved items, highlights, notes, reading position and settings from the file are merged into this device. Existing items are kept.',
            confirmLabel: 'Restore backup',
        });
        if (!ok) return;
        const summary = await restoreBackup(raw);
        if (!summary) {
            toast('That file is not a UBook backup', 'error');
            return;
        }
        toast(
            `Restored ${summary.bookmarks + summary.favourites} saved items, ${summary.notes} notes and ${summary.highlights} highlights`,
            'success',
        );
    };

    const restoreFromFile = async (file: File) => {
        try {
            await applyBackup(JSON.parse(await file.text()));
        } catch {
            toast('That file is not valid JSON', 'error');
        }
    };

    const restoreFromDialog = async () => {
        try {
            const { open } = await import('@tauri-apps/plugin-dialog');
            const path = await open({
                multiple: false,
                filters: [{ name: 'UBook backup', extensions: ['json'] }],
            });
            if (!path || Array.isArray(path)) return;
            const parsed = await ubook.fs.read(path);
            if (parsed === false) {
                toast('Could not read that file', 'error');
                return;
            }
            await applyBackup(parsed);
        } catch {
            toast('Could not read that file', 'error');
        }
    };

    const resetAllSettings = async () => {
        const ok = await confirm({
            title: 'Reset all settings?',
            message:
                'Appearance, reading, search and audio preferences return to their defaults. Notes, highlights and bookmarks are not affected.',
            confirmLabel: 'Reset settings',
            danger: true,
        });
        if (!ok) return;
        setSetting('appearance', DEFAULT_SETTINGS.appearance);
        setSetting('reader', DEFAULT_SETTINGS.reader);
        setSetting('search', DEFAULT_SETTINGS.search);
        setSetting('audio', DEFAULT_SETTINGS.audio);
        toast('Settings reset to defaults', 'success');
    };

    const resetProgress = async () => {
        const ok = await confirm({
            title: 'Forget your reading position?',
            message: 'The app will stop resuming to your last section. Your history stays until you clear it.',
            confirmLabel: 'Forget position',
        });
        if (!ok) return;
        await clearProgress();
        toast('Reading position cleared', 'success');
    };

    const resetHistory = async () => {
        const ok = await confirm({
            title: 'Clear recently read?',
            message: 'The list of recent sections on Home will be emptied.',
            confirmLabel: 'Clear history',
        });
        if (!ok) return;
        await clearHistory();
        toast('Reading history cleared', 'success');
    };

    const resetSearchHistory = async () => {
        await clearSearchHistory();
        toast('Search history cleared', 'success');
    };

    const testVoice = async () => {
        setTestingVoice(true);
        try {
            const audio = await ubook.tts.generate('This is a sample of the read aloud voice.');
            if (audio && !audio.includes('[ERR]')) {
                await ubook.player.play(audio);
                toast('Playing a voice sample', 'info');
            } else {
                toast('Read aloud is not available', 'error');
            }
        } catch {
            toast('Read aloud is not available', 'error');
        } finally {
            setTestingVoice(false);
        }
    };

    return (
        <div className="h-full overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-2xl px-5 pt-7 pb-16 sm:px-8 sm:pt-9">
                <h1 className="font-ub-display text-2xl font-semibold tracking-tight text-ub-text sm:text-[28px]">
                    Settings
                </h1>
                <p className="mt-1 text-[12px] text-ub-muted">
                    Preferences are stored on this device and applied immediately.
                </p>

                <div className="mt-5 divide-y divide-ub-border rounded-ub-lg border border-ub-border bg-ub-surface-raised px-5 sm:px-6">
                    <SettingsSection
                        title="Appearance"
                        icon="sun"
                        description="The look of the app around the book."
                    >
                        <Segmented
                            ariaLabel="App theme"
                            value={settings.appearance.theme}
                            onChange={(value) => setSetting('appearance', { theme: value })}
                            options={[
                                { value: 'light', label: 'Light' },
                                { value: 'dark', label: 'Dark' },
                                { value: 'system', label: 'System' },
                            ]}
                        />
                        <Switch
                            label="Reduced motion"
                            description="Disable transitions and animations"
                            checked={settings.appearance.reducedMotion}
                            onChange={(value) => setSetting('appearance', { reducedMotion: value })}
                        />
                    </SettingsSection>

                    <SettingsSection
                        title="Reading"
                        icon="book"
                        description="Typography and the colour of the reading page."
                    >
                        <Range
                            label="Text size"
                            value={settings.reader.fontSize}
                            min={15}
                            max={30}
                            onChange={(value) => setSetting('reader', { fontSize: value })}
                            format={(value) => `${value}px`}
                        />
                        <Range
                            label="Line spacing"
                            value={settings.reader.lineHeight}
                            min={1.4}
                            max={2.2}
                            step={0.05}
                            onChange={(value) => setSetting('reader', { lineHeight: value })}
                            format={(value) => value.toFixed(2)}
                        />
                        <Range
                            label="Line width"
                            value={settings.reader.maxWidth}
                            min={50}
                            max={90}
                            onChange={(value) => setSetting('reader', { maxWidth: value })}
                            format={(value) => `${value}ch`}
                        />
                        <div className="py-2.5">
                            <p className="mb-1.5 text-sm font-medium text-ub-text">Typeface</p>
                            <Segmented
                                ariaLabel="Reader typeface"
                                value={settings.reader.fontFamily}
                                onChange={(value) => setSetting('reader', { fontFamily: value })}
                                options={[
                                    { value: 'serif', label: 'Serif' },
                                    { value: 'sans', label: 'Sans' },
                                ]}
                            />
                        </div>
                        <div className="py-2.5">
                            <div className="mb-2 flex items-baseline justify-between">
                                <p className="text-sm font-medium text-ub-text">Reading theme</p>
                                <span className="text-[10px] text-ub-muted">book page only</span>
                            </div>
                            <ReadingThemePicker
                                value={settings.reader.theme}
                                onChange={(theme) => setSetting('reader', { theme })}
                            />
                        </div>
                        <Switch
                            label="Justify text"
                            description="Align both edges of each paragraph"
                            checked={settings.reader.justifyText}
                            onChange={(value) => setSetting('reader', { justifyText: value })}
                        />
                    </SettingsSection>

                    <SettingsSection
                        title="Search"
                        icon="search"
                        description="How the command palette behaves."
                    >
                        <Select
                            label="Default mode"
                            value={settings.search.defaultMode}
                            onChange={(value) => setSetting('search', { defaultMode: value })}
                            options={[
                                { value: 'text', label: 'Full text' },
                                { value: 'titles', label: 'Section titles' },
                            ]}
                        />
                        <Switch
                            label="Remember searches"
                            description="Keep recent queries in the palette"
                            checked={settings.search.saveHistory}
                            onChange={(value) => setSetting('search', { saveHistory: value })}
                        />
                        <DataRow
                            label="Search history"
                            value={
                                searchHistory.length > 0
                                    ? `${searchHistory.length} saved ${searchHistory.length === 1 ? 'query' : 'queries'}`
                                    : 'Empty'
                            }
                            action="Clear"
                            onAction={() => void resetSearchHistory()}
                            disabled={searchHistory.length === 0}
                        />
                    </SettingsSection>

                    <SettingsSection title="Audio" icon="volume" description="Read-aloud playback.">
                        <Range
                            label="Speech speed"
                            value={settings.audio.speed}
                            min={0.6}
                            max={1.4}
                            step={0.05}
                            onChange={(value) => setSetting('audio', { speed: value })}
                            format={(value) => `${value.toFixed(2)}×`}
                        />
                        {isTauri() && (
                            <div className="flex items-center justify-between gap-3 py-2">
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-ub-text">Speech engine</p>
                                    <p className="truncate text-[11px] text-ub-muted">
                                        {ttsEngine || 'Reading configuration…'}
                                    </p>
                                </div>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    icon="play"
                                    onClick={() => void testVoice()}
                                    disabled={testingVoice}
                                >
                                    Test
                                </Button>
                            </div>
                        )}
                    </SettingsSection>

                    <SettingsSection
                        title="Your data"
                        icon="save"
                        description="Everything stays on this device."
                    >
                        <DataRow
                            label="Reading position"
                            value={
                                progress
                                    ? `Paper ${progress.ref.paperId} · section ${progress.ref.sectionNumber}`
                                    : 'Not set'
                            }
                            action="Forget"
                            onAction={() => void resetProgress()}
                            disabled={!progress}
                        />
                        <DataRow
                            label="Recently read"
                            value={history.length > 0 ? `${history.length} entries` : 'Empty'}
                            action="Clear"
                            onAction={() => void resetHistory()}
                            disabled={history.length === 0}
                        />

                        <div className="mt-4 rounded-ub-md border border-ub-border bg-ub-surface p-3">
                            <p className="text-sm font-medium text-ub-text">Back up everything</p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-ub-muted">
                                Settings, reading position, history, bookmarks, favourites, notes
                                and highlights in one file.
                            </p>
                            <div className="mt-2.5 flex flex-wrap gap-2">
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    icon="download"
                                    onClick={() => void exportBackup()}
                                >
                                    Back up everything
                                </Button>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    icon="upload"
                                    onClick={() =>
                                        isTauri()
                                            ? void restoreFromDialog()
                                            : backupInputRef.current?.click()
                                    }
                                >
                                    Restore backup
                                </Button>
                                <input
                                    ref={backupInputRef}
                                    type="file"
                                    accept="application/json,.json"
                                    className="hidden"
                                    onChange={(event) => {
                                        const file = event.target.files?.[0];
                                        if (file) void restoreFromFile(file);
                                        event.target.value = '';
                                    }}
                                />
                            </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                            <Button variant="ghost" size="sm" icon="download" onClick={() => void exportSettings()}>
                                Settings only
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                icon="upload"
                                onClick={() =>
                                    isTauri() ? void importFromDialog() : importRef.current?.click()
                                }
                            >
                                Import settings
                            </Button>
                            <input
                                ref={importRef}
                                type="file"
                                accept="application/json,.json"
                                className="hidden"
                                onChange={(event) => {
                                    const file = event.target.files?.[0];
                                    if (file) void importFromFile(file);
                                    event.target.value = '';
                                }}
                            />
                            <Button variant="ghost" size="sm" onClick={() => void resetAllSettings()}>
                                Reset all settings
                            </Button>
                        </div>
                    </SettingsSection>

                    <SettingsSection title="Keyboard shortcuts" icon="type">
                        <dl className="grid gap-1.5 text-[12px]">
                            {[
                                ['Ctrl / Cmd + K', 'Open search'],
                                ['Ctrl / Cmd + ,', 'Open settings'],
                                ['← / →', 'Previous / next section'],
                                ['+ / −', 'Reading text size'],
                                ['Esc', 'Close dialogs and menus'],
                            ].map(([keys, action]) => (
                                <div key={keys} className="flex items-center justify-between gap-3">
                                    <dt className="text-ub-text-soft">{action}</dt>
                                    <dd className="font-ub-mono text-[10.5px] text-ub-muted">{keys}</dd>
                                </div>
                            ))}
                        </dl>
                    </SettingsSection>

                    <SettingsSection title="About" icon="info">
                        <div className="flex items-center gap-3 py-1">
                            <BrandMark size={34} />
                            <div>
                                <p className="font-ub-display text-sm font-semibold text-ub-text">
                                    The Urantia Book
                                </p>
                                <p className="text-[11px] text-ub-muted">
                                    Offline reader · version {version}
                                </p>
                            </div>
                        </div>
                        <p className="mt-2 text-[11.5px] leading-relaxed text-ub-text-soft">
                            A calm, offline reader for The Urantia Book. Your reading position,
                            notes and highlights never leave this device.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                            <Button variant="ghost" size="sm" icon="external" onClick={() => openExternal(REPO_URL)}>
                                Source code
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                icon="external"
                                onClick={() => openExternal(`${REPO_URL}/blob/main/LICENSE`)}
                            >
                                License (GPL-3.0)
                            </Button>
                        </div>
                    </SettingsSection>
                </div>

                <p className="mt-6 text-center text-[10.5px] text-ub-muted">
                    Made for reading, not for distraction.
                </p>
            </div>
        </div>
    );
}
