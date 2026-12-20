import type { ReadingTheme, ReaderFont } from '../types';
import { DEFAULT_SETTINGS } from '../lib/settings';
import { useApp } from '../state/AppContext';
import { Button, DialogHeader, Icon, Modal, Range, Segmented, Switch } from './ui';

const READING_THEMES: Array<{ value: ReadingTheme; label: string; bg: string; fg: string }> = [
    { value: 'paper', label: 'Paper', bg: '#FCFAF4', fg: '#24222E' },
    { value: 'sepia', label: 'Sepia', bg: '#F3E7CE', fg: '#3B2F23' },
    { value: 'night', label: 'Night', bg: '#12141C', fg: '#D7D2C6' },
    { value: 'ink', label: 'Ink', bg: '#0B0B0C', fg: '#EDEDED' },
];

export function ReadingThemePicker({
    value,
    onChange,
}: {
    value: ReadingTheme;
    onChange: (theme: ReadingTheme) => void;
}) {
    return (
        <div className="grid grid-cols-4 gap-2">
            {READING_THEMES.map((theme) => {
                const selected = value === theme.value;
                return (
                    <button
                        key={theme.value}
                        onClick={() => onChange(theme.value)}
                        aria-pressed={selected}
                        className={`flex flex-col items-center gap-1.5 rounded-ub-md border p-1.5 transition-colors ${
                            selected
                                ? 'border-ub-primary ring-1 ring-ub-primary'
                                : 'border-ub-border hover:border-ub-border-strong'
                        }`}
                    >
                        <span
                            className="relative flex h-10 w-full items-center justify-center rounded-[5px] border border-black/10 font-ub-display text-base"
                            style={{ backgroundColor: theme.bg, color: theme.fg }}
                            aria-hidden="true"
                        >
                            Aa
                            {selected && (
                                <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-ub-primary text-ub-bg shadow-sm">
                                    <Icon name="check" size={10} />
                                </span>
                            )}
                        </span>
                        <span className="text-[10.5px] text-ub-text-soft">{theme.label}</span>
                    </button>
                );
            })}
        </div>
    );
}

export function TypographyMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { settings, setSetting } = useApp();
    const reader = settings.reader;

    return (
        <Modal open={open} onClose={onClose} labelledBy="typography-title" variant="sheet" className="sm:max-w-md">
            <DialogHeader
                id="typography-title"
                title="Reading appearance"
                subtitle="Comfort settings for the text"
                icon="type"
                onClose={onClose}
            />
            <div className="overflow-y-auto px-5 pb-6 sm:px-6">
                <Range
                    label="Text size"
                    value={reader.fontSize}
                    min={15}
                    max={30}
                    onChange={(value) => setSetting('reader', { fontSize: value })}
                    format={(value) => `${value}px`}
                />
                <Range
                    label="Line spacing"
                    value={reader.lineHeight}
                    min={1.4}
                    max={2.2}
                    step={0.05}
                    onChange={(value) => setSetting('reader', { lineHeight: value })}
                    format={(value) => value.toFixed(2)}
                />
                <Range
                    label="Line width"
                    value={reader.maxWidth}
                    min={50}
                    max={90}
                    onChange={(value) => setSetting('reader', { maxWidth: value })}
                    format={(value) => `${value}ch`}
                />

                <div className="py-2.5">
                    <p className="mb-1.5 text-sm font-medium text-ub-text">Typeface</p>
                    <Segmented<ReaderFont>
                        ariaLabel="Reader typeface"
                        value={reader.fontFamily}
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
                        value={reader.theme}
                        onChange={(theme) => setSetting('reader', { theme })}
                    />
                </div>

                <Switch
                    label="Justify text"
                    description="Align both edges of the paragraph"
                    checked={reader.justifyText}
                    onChange={(value) => setSetting('reader', { justifyText: value })}
                />

                <div className="mt-4 flex justify-end border-t border-ub-border pt-4">
                    <Button
                        variant="ghost"
                        size="sm"
                        icon="history"
                        onClick={() => setSetting('reader', DEFAULT_SETTINGS.reader)}
                    >
                        Reset
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
