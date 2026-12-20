/**
 * Hierarchical table of contents: Part -> Paper -> Section.
 *
 * Parts load on demand. Typing in the filter loads the whole book once and
 * shows a flat, ranked list of matching sections instead.
 */

import { useEffect, useMemo, useState } from 'react';
import type { Part, SectionLocation } from '../types';
import { loadCombined, loadPart, PART_META, sectionIndex, sameRef } from '../lib/book';
import { useApp } from '../state/AppContext';
import { Icon, Spinner } from './ui';
import { useDebouncedValue } from '../lib/hooks';

const PAPER_KEY = (partId: number, paperId: number) => `${partId}-${paperId}`;

export function partNumeral(partId: number): string {
    return ['', 'I', 'II', 'III', 'IV'][partId] ?? '';
}

export function BookTree({ onNavigate }: { onNavigate?: () => void }) {
    const { openSection, current, bookmarks } = useApp();
    const [parts, setParts] = useState<Record<number, Part>>({});
    const [loadingParts, setLoadingParts] = useState<number[]>([]);
    const [expandedParts, setExpandedParts] = useState<number[]>([]);
    const [expandedPapers, setExpandedPapers] = useState<string[]>([]);
    const [filter, setFilter] = useState('');
    const debouncedFilter = useDebouncedValue(filter, 220);
    const [filterResults, setFilterResults] = useState<SectionLocation[] | null>(null);
    const [filtering, setFiltering] = useState(false);

    const bookmarkedKeys = useMemo(
        () =>
            new Set(
                bookmarks.map((item) => `${Number(item.part_id)}-${Number(item.paper_id)}-${Number(item.section_number)}`),
            ),
        [bookmarks],
    );

    const load = async (partId: number) => {
        if (parts[partId] || loadingParts.includes(partId)) return;
        setLoadingParts((prev) => [...prev, partId]);
        try {
            const part = await loadPart(partId);
            if (part) setParts((prev) => ({ ...prev, [partId]: part }));
        } finally {
            setLoadingParts((prev) => prev.filter((id) => id !== partId));
        }
    };

    const togglePart = (partId: number) => {
        setExpandedParts((prev) =>
            prev.includes(partId) ? prev.filter((id) => id !== partId) : [...prev, partId],
        );
        void load(partId);
    };

    const togglePaper = (partId: number, paperId: number) => {
        const key = PAPER_KEY(partId, paperId);
        setExpandedPapers((prev) =>
            prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
        );
    };

    useEffect(() => {
        const query = debouncedFilter.trim().toLowerCase();
        if (!query) {
            setFilterResults(null);
            return;
        }
        let cancelled = false;
        setFiltering(true);
        (async () => {
            const allParts = await loadCombined();
            if (cancelled) return;
            const matches: SectionLocation[] = [];
            for (const part of allParts) {
                for (const location of sectionIndex(part)) {
                    if (
                        location.sectionTitle.toLowerCase().includes(query) ||
                        location.paperTitle.toLowerCase().includes(query)
                    ) {
                        matches.push(location);
                    }
                }
            }
            if (!cancelled) setFilterResults(matches);
            setFiltering(false);
        })();
        return () => {
            cancelled = true;
        };
    }, [debouncedFilter]);

    const navigate = (location: SectionLocation) => {
        void openSection(location);
        onNavigate?.();
    };

    const rowBase =
        'group flex w-full items-center gap-2 rounded-ub-sm px-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ub-primary/60';

    return (
        <nav aria-label="Book contents" className="flex min-h-0 flex-1 flex-col">
            <div className="px-3 pb-2">
                <label className="relative block">
                    <span className="sr-only">Filter contents</span>
                    <Icon
                        name="search"
                        size={14}
                        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ub-muted"
                    />
                    <input
                        value={filter}
                        onChange={(event) => setFilter(event.target.value)}
                        placeholder="Filter papers & sections"
                        className="h-11 w-full rounded-ub-sm border border-transparent bg-ub-surface-sunken pr-2 pl-8 text-[12px] text-ub-text placeholder:text-ub-muted focus:border-ub-primary focus:outline-none sm:h-8"
                    />
                </label>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
                {filterResults ? (
                    <div>
                        <div className="flex items-center justify-between px-2 py-1.5">
                            <span className="text-[10px] font-semibold tracking-[0.12em] text-ub-muted uppercase">
                                {filtering ? 'Searching…' : `${filterResults.length} matches`}
                            </span>
                            {filtering && <Spinner size={12} className="text-ub-muted" />}
                        </div>
                        {filterResults.slice(0, 60).map((location) => {
                            const active = sameRef(current, location);
                            return (
                                <button
                                    key={`${location.partId}-${location.paperId}-${location.sectionNumber}`}
                                    onClick={() => navigate(location)}
                                    className={`${rowBase} min-h-11 py-1.5 sm:min-h-9 ${active ? 'bg-ub-primary-soft text-ub-primary' : 'text-ub-text-soft hover:bg-ub-surface-sunken hover:text-ub-text'}`}
                                >
                                    <span className="w-8 shrink-0 font-ub-mono text-[10px] text-ub-muted">
                                        {location.paperId}:{location.sectionNumber}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[12.5px] font-medium">
                                            {location.sectionTitle}
                                        </span>
                                        <span className="block truncate text-[10.5px] text-ub-muted">
                                            {location.paperTitle}
                                        </span>
                                    </span>
                                </button>
                            );
                        })}
                        {filterResults.length > 60 && (
                            <p className="px-2 py-2 text-[11px] text-ub-muted">
                                Showing the first 60. Refine the filter to narrow the list.
                            </p>
                        )}
                        {filterResults.length === 0 && !filtering && (
                            <p className="px-2 py-6 text-center text-xs text-ub-muted">No matching sections.</p>
                        )}
                    </div>
                ) : (
                    <ul className="space-y-0.5">
                        {PART_META.map((meta) => {
                            const expanded = expandedParts.includes(meta.id);
                            const part = parts[meta.id];
                            const loading = loadingParts.includes(meta.id);
                            return (
                                <li key={meta.id}>
                                    <button
                                        onClick={() => togglePart(meta.id)}
                                        aria-expanded={expanded}
                                        className={`${rowBase} min-h-11 py-1.5 ${expanded ? 'text-ub-text' : 'text-ub-text-soft hover:text-ub-text'} hover:bg-ub-surface-sunken`}
                                    >
                                        <span
                                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                                            style={{
                                                backgroundColor: meta.accent,
                                                color: meta.id === 0 ? '#1b1408' : '#fff',
                                            }}
                                            aria-hidden="true"
                                        >
                                            {meta.id === 0 ? '✦' : partNumeral(meta.id)}
                                        </span>
                                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
                                            {meta.shortTitle}
                                        </span>
                                        {loading ? (
                                            <Spinner size={12} className="text-ub-muted" />
                                        ) : (
                                            <Icon
                                                name={expanded ? 'chevron-down' : 'chevron-right'}
                                                size={14}
                                                className="shrink-0 text-ub-muted"
                                            />
                                        )}
                                    </button>

                                    {expanded && part && (
                                        <ul className="mt-0.5 mb-1 ml-3 space-y-0.5 border-l border-ub-border pl-1.5">
                                            {part.papers.map((paper) => {
                                                const paperKey = PAPER_KEY(meta.id, paper.paper_id);
                                                const paperExpanded = expandedPapers.includes(paperKey);
                                                return (
                                                    <li key={paperKey}>
                                                        <button
                                                            onClick={() => togglePaper(meta.id, paper.paper_id)}
                                                            aria-expanded={paperExpanded}
                                                            className={`${rowBase} min-h-11 py-1 text-ub-text-soft sm:min-h-8 hover:bg-ub-surface-sunken hover:text-ub-text`}
                                                        >
                                                            <span className="w-7 shrink-0 font-ub-mono text-[9.5px] text-ub-muted">
                                                                {paper.paper_id === 0 ? '0' : paper.paper_id}
                                                            </span>
                                                            <span className="min-w-0 flex-1 truncate text-[12px]">
                                                                {paper.title}
                                                            </span>
                                                            <Icon
                                                                name={paperExpanded ? 'chevron-down' : 'chevron-right'}
                                                                size={12}
                                                                className="shrink-0 text-ub-muted"
                                                            />
                                                        </button>
                                                        {paperExpanded && (
                                                            <ul className="ml-2 border-l border-ub-border/70 pl-1.5">
                                                                {paper.sections.map((section) => {
                                                                    const key = `${meta.id}-${paper.paper_id}-${section.section_number}`;
                                                                    const active =
                                                                        current?.partId === meta.id &&
                                                                        current?.paperId === paper.paper_id &&
                                                                        current?.sectionNumber === section.section_number;
                                                                    return (
                                                                        <li key={key}>
                                                                            <button
                                                                                onClick={() =>
                                                                                    navigate({
                                                                                        partId: meta.id,
                                                                                        paperId: paper.paper_id,
                                                                                        sectionNumber: section.section_number,
                                                                                        partTitle: meta.title,
                                                                                        paperTitle: paper.title,
                                                                                        sectionTitle: section.title,
                                                                                    })
                                                                                }
                                                                                className={`${rowBase} min-h-11 py-1 sm:min-h-8 ${active ? 'bg-ub-primary-soft text-ub-primary' : 'text-ub-text-soft hover:bg-ub-surface-sunken hover:text-ub-text'}`}
                                                                            >
                                                                                <span className="w-6 shrink-0 font-ub-mono text-[9.5px] text-ub-muted">
                                                                                    {section.section_number}
                                                                                </span>
                                                                                <span className="min-w-0 flex-1 truncate text-[12px]">
                                                                                    {section.title}
                                                                                </span>
                                                                                {bookmarkedKeys.has(key) && (
                                                                                    <Icon
                                                                                        name="bookmark"
                                                                                        size={11}
                                                                                        className="shrink-0 text-ub-accent"
                                                                                    />
                                                                                )}
                                                                            </button>
                                                                        </li>
                                                                    );
                                                                })}
                                                            </ul>
                                                        )}
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </nav>
    );
}
