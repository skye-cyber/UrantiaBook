/**
 * Home: the one obvious next action (continue reading), recent history,
 * the five parts, saved-item shortcuts and a random-passage entry point.
 */

import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import {
    firstSectionOfPart,
    PART_META,
    partMeta,
    partNumeral,
    paperLabel,
    randomSection,
    refProgress,
} from '../lib/book';
import { BrandMark } from './Shell';
import { Button, Icon, Spinner, type IconName } from './ui';

function SectionHeading({ title, hint }: { title: string; hint?: string }) {
    return (
        <div className="mb-2 flex items-baseline justify-between gap-3 px-0.5">
            <h2 className="text-[10.5px] font-semibold tracking-[0.16em] text-ub-muted uppercase">{title}</h2>
            {hint && <span className="text-[10.5px] text-ub-muted">{hint}</span>}
        </div>
    );
}

export function Home() {
    const {
        progress,
        history,
        bookmarks,
        favourites,
        notes,
        highlights,
        openSection,
        navigate,
        openSearch,
        setSavedTab,
    } = useApp();
    const [choosing, setChoosing] = useState(false);

    const resumeEntry = useMemo(() => {
        if (!progress) return null;
        return (
            history.find(
                (entry) =>
                    entry.partId === progress.ref.partId &&
                    entry.paperId === progress.ref.paperId &&
                    entry.sectionNumber === progress.ref.sectionNumber,
            ) ?? null
        );
    }, [progress, history]);

    const startReading = async () => {
        const first = await firstSectionOfPart(progress?.ref.partId ?? 0);
        if (first) void openSection(first);
    };

    const openPart = async (partId: number) => {
        const first = await firstSectionOfPart(partId);
        if (first) void openSection(first);
    };

    const surprise = async () => {
        setChoosing(true);
        const location = await randomSection();
        setChoosing(false);
        if (location) void openSection(location);
    };

    const recent = history.slice(0, 4);
    const pct = progress ? Math.max(1, Math.round(refProgress(progress.ref) * 100)) : 0;

    const libraryTiles: Array<{ tab: 'bookmarks' | 'favourites' | 'notes' | 'highlights'; icon: IconName; label: string; count: number; tone: string }> = [
        { tab: 'bookmarks', icon: 'bookmark', label: 'Bookmarks', count: bookmarks.length, tone: 'text-ub-primary' },
        { tab: 'favourites', icon: 'heart', label: 'Favourites', count: favourites.length, tone: 'text-ub-rose' },
        { tab: 'notes', icon: 'note', label: 'Notes', count: notes.length, tone: 'text-ub-success' },
        { tab: 'highlights', icon: 'highlight', label: 'Highlights', count: highlights.length, tone: 'text-ub-accent' },
    ];

    return (
        <div className="h-full overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-2xl px-5 pt-7 pb-16 sm:px-8 sm:pt-10">
                {/* Hero */}
                <div className="relative mb-7">
                    <p className="text-[10px] font-semibold tracking-[0.22em] text-ub-accent uppercase">
                        The Urantia Book
                    </p>
                    <h1 className="mt-2 max-w-md font-ub-display text-[28px] leading-[1.15] font-semibold tracking-tight text-ub-text sm:text-[34px]">
                        A quiet place to read.
                    </h1>
                    <p className="mt-2 text-[12.5px] text-ub-muted">
                        196 papers + Foreword · five parts · stored on this device
                    </p>
                    <div className="pointer-events-none absolute -top-1 right-0 opacity-15" aria-hidden="true">
                        <BrandMark size={72} />
                    </div>
                </div>

                {/* Continue / start */}
                <section className="rounded-ub-lg border border-ub-border bg-ub-surface-raised p-4 shadow-ub-sm sm:p-5">
                    <div className="min-w-0">
                        <p className="text-[10px] font-semibold tracking-[0.16em] text-ub-muted uppercase">
                            {progress ? 'Continue reading' : 'Start reading'}
                        </p>
                        <h2 className="mt-1.5 truncate font-ub-display text-lg font-semibold text-ub-text sm:text-xl">
                            {resumeEntry?.sectionTitle ?? (progress ? `Paper ${progress.ref.paperId}` : 'The Foreword')}
                        </h2>
                        <p className="mt-0.5 truncate text-[11.5px] text-ub-muted">
                            {resumeEntry
                                ? `${resumeEntry.partTitle} · ${resumeEntry.paperTitle}`
                                : progress
                                    ? `${partMeta(progress.ref.partId).title} · ${paperLabel(progress.ref.paperId)}`
                                    : 'The introduction to the Urantia Papers'}
                        </p>
                    </div>

                    {progress && (
                        <div className="mt-4">
                            <div className="mb-1.5 flex items-center justify-between text-[10px] text-ub-muted">
                                <span>Your place in the book</span>
                                <span className="font-ub-mono">{pct}%</span>
                            </div>
                            <div className="h-1 overflow-hidden rounded-full bg-ub-surface-sunken" aria-hidden="true">
                                <div className="h-full rounded-full bg-ub-accent" style={{ width: `${pct}%` }} />
                            </div>
                        </div>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                            variant="primary"
                            icon="book"
                            onClick={() => {
                                if (progress) void openSection(progress.ref, { restoreScroll: true });
                                else void startReading();
                            }}
                        >
                            {progress ? 'Continue reading' : 'Begin the Foreword'}
                        </Button>
                        <Button variant="ghost" icon="search" onClick={() => openSearch()}>
                            Search
                        </Button>
                    </div>
                </section>

                {/* Recently read */}
                {recent.length > 0 && (
                    <section className="mt-8">
                        <SectionHeading title="Recently read" />
                        <ul className="divide-y divide-ub-border/70 overflow-hidden rounded-ub-md border border-ub-border bg-ub-surface-raised">
                            {recent.map((entry) => (
                                <li key={`${entry.partId}-${entry.paperId}-${entry.sectionNumber}`}>
                                    <button
                                        onClick={() => void openSection(entry)}
                                        className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-ub-surface-sunken"
                                    >
                                        <span className="w-10 shrink-0 font-ub-mono text-[10px] text-ub-muted">
                                            {entry.paperId}:{entry.sectionNumber}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[13px] font-medium text-ub-text">
                                                {entry.sectionTitle}
                                            </span>
                                            <span className="block truncate text-[10.5px] text-ub-muted">
                                                {entry.paperTitle}
                                            </span>
                                        </span>
                                        <Icon name="chevron-right" size={14} className="shrink-0 text-ub-muted" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {/* Browse */}
                <section className="mt-8">
                    <SectionHeading title="Browse the book" hint="5 parts" />
                    <div className="space-y-1.5">
                        {PART_META.map((part) => (
                            <button
                                key={part.id}
                                data-part-card={part.id}
                                onClick={() => void openPart(part.id)}
                                className="group flex w-full items-center gap-3 rounded-ub-md border border-ub-border bg-ub-surface-raised px-3.5 py-3 text-left transition-colors hover:border-ub-border-strong hover:bg-ub-surface"
                            >
                                <span
                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                                    style={{
                                        backgroundColor: part.accent,
                                        color: part.id === 0 ? '#1b1408' : '#fff',
                                    }}
                                    aria-hidden="true"
                                >
                                    {part.id === 0 ? '✦' : partNumeral(part.id)}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[13.5px] font-semibold text-ub-text">
                                        {part.title}
                                    </span>
                                    <span className="mt-0.5 line-clamp-2 block text-[11px] text-ub-muted">
                                        {part.subtitle}
                                    </span>
                                </span>
                                <span className="hidden shrink-0 font-ub-mono text-[10px] text-ub-muted sm:block">
                                    {part.id === 0 ? '13 sections' : `${part.paperCount} papers`}
                                </span>
                                <Icon name="chevron-right" size={14} className="shrink-0 text-ub-muted" />
                            </button>
                        ))}
                    </div>
                </section>

                {/* Library */}
                <section className="mt-8">
                    <SectionHeading title="Your library" />
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {libraryTiles.map((tile) => (
                            <button
                                key={tile.tab}
                                onClick={() => {
                                    setSavedTab(tile.tab);
                                    navigate({ name: 'saved', tab: tile.tab });
                                }}
                                className="flex flex-col items-start gap-1.5 rounded-ub-md border border-ub-border bg-ub-surface-raised px-3.5 py-3 text-left transition-colors hover:border-ub-border-strong hover:bg-ub-surface"
                            >
                                <span className={`flex items-center gap-1.5 ${tile.tone}`}>
                                    <Icon name={tile.icon} size={14} />
                                    <span className="text-[10.5px] font-medium text-ub-muted">{tile.label}</span>
                                </span>
                                <span className="font-ub-display text-xl font-semibold text-ub-text">
                                    {tile.count}
                                </span>
                            </button>
                        ))}
                    </div>
                </section>

                {/* Discover */}
                <section className="mt-8">
                    <div className="flex items-center justify-between gap-3 rounded-ub-md border border-dashed border-ub-border-strong px-4 py-3">
                        <div className="min-w-0">
                            <p className="text-[13px] font-medium text-ub-text">Open something at random</p>
                            <p className="mt-0.5 text-[11px] text-ub-muted">
                                A passage from anywhere in the book.
                            </p>
                        </div>
                        <Button
                            variant="secondary"
                            size="sm"
                            icon="shuffle"
                            onClick={() => void surprise()}
                            disabled={choosing}
                        >
                            {choosing ? <Spinner size={13} /> : 'Surprise me'}
                        </Button>
                    </div>
                </section>

                <p className="mt-10 text-center text-[10.5px] leading-relaxed text-ub-muted">
                    Everything is available offline. Your place, notes and highlights stay on this device.
                </p>
            </div>
        </div>
    );
}
