/**
 * Search command palette (Ctrl/Cmd+K).
 *
 * Text mode ranks full-text matches with Lunr once the one-time index is
 * ready; until then substring results are shown immediately. Titles mode
 * searches section and paper titles directly.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { SearchHit, SearchMode } from '../types';
import { useApp } from '../state/AppContext';
import { PART_META, partIdForPaper, partMeta } from '../lib/book';
import { parseReference, referenceParagraph, referenceToRef } from '../lib/reference';
import { useDebouncedValue } from '../lib/hooks';
import {
    ensureIndex,
    getIndexProgress,
    invalidateSearchCache,
    isIndexReady,
    runSearch,
    subscribeIndexProgress,
} from '../lib/search';
import { Icon, Kbd, Modal, Segmented, Spinner } from './ui';

export function SearchPalette() {
    const {
        searchOpen,
        searchSeed,
        closeSearch,
        openSection,
        settings,
        searchHistory,
        rememberSearch,
        toast,
    } = useApp();

    const [query, setQuery] = useState('');
    const [mode, setMode] = useState<SearchMode>(settings.search.defaultMode);
    const [partFilter, setPartFilter] = useState<number | null>(null);
    const [results, setResults] = useState<SearchHit[]>([]);
    const [searching, setSearching] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const [indexReady, setIndexReady] = useState(isIndexReady());
    const [indexProgress, setIndexProgress] = useState(getIndexProgress());
    const [indexEpoch, setIndexEpoch] = useState(0);

    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const requestId = useRef(0);
    const debouncedQuery = useDebouncedValue(query, 180);

    // Reset when the palette opens (the seed comes from other UI entry points).
    useEffect(() => {
        if (!searchOpen) return;
        setQuery(searchSeed);
        setActiveIndex(0);
        setMode(settings.search.defaultMode);
        const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchOpen, searchSeed]);

    // Build the index once per session, in the background.
    useEffect(() => {
        if (!searchOpen) return;
        const unsubscribe = subscribeIndexProgress(setIndexProgress);
        let cancelled = false;
        void ensureIndex().then((ok) => {
            if (cancelled) return;
            setIndexReady(ok);
            if (ok) {
                invalidateSearchCache();
                // Re-run the current query against Lunr.
                setIndexEpoch((epoch) => epoch + 1);
            }
        });
        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, [searchOpen]);

    useEffect(() => {
        if (!searchOpen) return;
        const q = debouncedQuery.trim();
        if (!q) {
            setResults([]);
            setSearching(false);
            return;
        }
        const id = ++requestId.current;
        setSearching(true);
        void runSearch(q, { mode, partId: partFilter })
            .then((hits) => {
                if (id !== requestId.current) return;
                setResults(hits);
                // With a reference the first "row" is the go-to action.
                setActiveIndex(parseReference(q) ? -1 : 0);
            })
            .finally(() => {
                if (id === requestId.current) setSearching(false);
            });
    }, [debouncedQuery, mode, partFilter, searchOpen, indexReady, indexEpoch]);

    const reference = useMemo(() => parseReference(query), [query]);

    const openHit = (hit: SearchHit) => {
        rememberSearch(query);
        void openSection(
            {
                partId: hit.doc.part_id,
                paperId: hit.doc.paper_id,
                sectionNumber: hit.doc.section_number,
            },
            { paragraph: hit.doc.paragraph_number },
        );
        closeSearch();
    };

    const openReference = () => {
        if (!reference) return;
        rememberSearch(query);
        void openSection(referenceToRef(reference), {
            paragraph: referenceParagraph(reference),
        });
        closeSearch();
    };

    const onKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActiveIndex((index) => Math.min(results.length - 1, index + 1));
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((index) => Math.max(reference ? -1 : 0, index - 1));
        } else if (event.key === 'Enter') {
            event.preventDefault();
            if (activeIndex === -1 && reference) {
                openReference();
                return;
            }
            const hit = results[activeIndex];
            if (hit) openHit(hit);
        }
    };

    useEffect(() => {
        const active = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
        active?.scrollIntoView({ block: 'nearest' });
    }, [activeIndex, results]);

    const status = useMemo(() => {
        if (mode === 'text' && !indexReady) {
            return `Preparing index · ${Math.round(indexProgress * 100)}%`;
        }
        if (searching) return 'Searching…';
        if (query.trim()) return `${results.length} result${results.length === 1 ? '' : 's'}`;
        return '';
    }, [mode, indexReady, indexProgress, searching, query, results.length]);

    return (
        <Modal
            open={searchOpen}
            onClose={closeSearch}
            labelledBy="search-title"
            className="sm:mt-[8vh] sm:max-w-[640px] sm:self-start"
        >
            <h2 id="search-title" className="sr-only">
                Search the book
            </h2>

            <div className="flex items-center gap-2.5 border-b border-ub-border px-4">
                <Icon name="search" size={18} className="shrink-0 text-ub-muted" />
                <input
                    ref={inputRef}
                    value={query}
                    onChange={(event) => {
                        const value = event.target.value;
                        setQuery(value);
                        setActiveIndex(parseReference(value) ? -1 : 0);
                    }}
                    onKeyDown={onKeyDown}
                    placeholder="Search the book…"
                    aria-label="Search the book"
                    autoComplete="off"
                    spellCheck={false}
                    className="h-13 min-h-12 w-full bg-transparent text-[16px] text-ub-text placeholder:text-ub-muted focus:outline-none sm:text-[15px]"
                />
                {searching ? (
                    <Spinner size={14} className="shrink-0 text-ub-muted" />
                ) : (
                    <button
                        onClick={closeSearch}
                        aria-label="Close search"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-ub-sm text-ub-muted hover:text-ub-text sm:h-8 sm:w-8"
                    >
                        <Kbd>esc</Kbd>
                    </button>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-ub-border px-3 py-2">
                <Segmented
                    ariaLabel="Search mode"
                    value={mode}
                    onChange={setMode}
                    options={[
                        { value: 'text', label: 'Full text' },
                        { value: 'titles', label: 'Titles' },
                    ]}
                />
                <label className="relative ml-auto">
                    <span className="sr-only">Filter by part</span>
                    <select
                        value={partFilter ?? 'all'}
                        onChange={(event) =>
                            setPartFilter(event.target.value === 'all' ? null : Number(event.target.value))
                        }
                        className="h-11 appearance-none rounded-ub-sm border border-ub-border bg-ub-surface-raised pr-7 pl-2.5 text-[11.5px] text-ub-text-soft focus:border-ub-primary focus:outline-none sm:h-8"
                    >
                        <option value="all">All parts</option>
                        {PART_META.map((part) => (
                            <option key={part.id} value={part.id}>
                                {part.id === 0 ? 'Foreword' : `Part ${['', 'I', 'II', 'III', 'IV'][part.id]}`}
                            </option>
                        ))}
                    </select>
                    <Icon
                        name="chevron-down"
                        size={12}
                        className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-ub-muted"
                    />
                </label>
                <span
                    aria-live="polite"
                    className="w-full font-ub-mono text-[10px] text-ub-muted sm:w-auto sm:pl-1"
                >
                    {status}
                </span>
            </div>

            <div
                ref={listRef}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1"
                role="listbox"
                aria-label="Search results"
                aria-busy={searching}
            >
                {reference && (
                    <button
                        role="option"
                        aria-selected={activeIndex === -1}
                        data-active={activeIndex === -1}
                        onMouseEnter={() => setActiveIndex(-1)}
                        onClick={openReference}
                        className={`mb-1 flex w-full items-center gap-3 border-b border-ub-border/60 border-l-[3px] border-l-ub-accent px-4 py-2.5 text-left transition-colors ${
                            activeIndex === -1 ? 'bg-ub-accent-soft' : 'bg-ub-accent-soft/40 hover:bg-ub-accent-soft/70'
                        }`}
                    >
                        <Icon name="compass" size={16} className="shrink-0 text-ub-accent" />
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-ub-text">
                                Go to {reference.label}
                            </span>
                            <span className="mt-0.5 block truncate text-[10.5px] text-ub-muted">
                                {partMeta(partIdForPaper(reference.paperId)).title} · press Enter
                            </span>
                        </span>
                        <Icon name="arrow-right" size={14} className="shrink-0 text-ub-muted" />
                    </button>
                )}
                {!query.trim() ? (
                    <div className="px-4 py-5">
                        {searchHistory.length > 0 ? (
                            <>
                                <p className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-ub-muted uppercase">
                                    Recent searches
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {searchHistory.map((item) => (
                                        <button
                                            key={item}
                                            onClick={() => setQuery(item)}
                                            className="inline-flex items-center gap-1.5 rounded-full border border-ub-border bg-ub-surface px-2.5 py-1 text-[12px] text-ub-text-soft hover:border-ub-border-strong hover:text-ub-text"
                                        >
                                            <Icon name="history" size={12} />
                                            {item}
                                        </button>
                                    ))}
                                </div>
                            </>
                        ) : (
                            <div className="text-center text-[12px] text-ub-muted">
                                <p>Search every paper, section and paragraph of the book.</p>
                                <p className="mt-1">
                                    Type a word or phrase, or a reference like{' '}
                                    <span className="font-ub-mono text-ub-text-soft">32:2.3</span>.
                                </p>
                            </div>
                        )}
                    </div>
                ) : results.length === 0 && !searching && query.trim().length < 2 ? (
                    <div className="px-6 py-12 text-center text-xs text-ub-muted">
                        Keep typing to search the book…
                    </div>
                ) : results.length === 0 && !searching ? (
                    <div className="px-6 py-12 text-center">
                        <p className="text-sm font-medium text-ub-text">No matches</p>
                        <p className="mt-1 text-xs text-ub-muted">
                            Try fewer words, or switch to Titles to find a section by name.
                        </p>
                    </div>
                ) : (
                    results.map((hit, index) => {
                        const active = index === activeIndex;
                        return (
                            <button
                                key={hit.doc.id}
                                role="option"
                                aria-selected={active}
                                data-active={active}
                                onMouseEnter={() => setActiveIndex(index)}
                                onClick={() => openHit(hit)}
                                className={`block w-full border-b border-l-[3px] border-ub-border/50 px-4 py-2.5 text-left transition-colors last:border-b-0 ${
                                    active
                                        ? 'border-l-ub-primary bg-ub-primary-soft'
                                        : 'border-l-transparent hover:bg-ub-surface'
                                }`}
                            >
                                <div className="flex items-baseline gap-2">
                                    <span className="min-w-0 flex-1 truncate font-ub-display text-[13.5px] font-semibold text-ub-text">
                                        {hit.doc.section_title}
                                    </span>
                                    <span className="shrink-0 font-ub-mono text-[10px] text-ub-muted">
                                        {hit.doc.paragraph_number}
                                    </span>
                                </div>
                                <p className="mt-0.5 truncate text-[10.5px] text-ub-muted">
                                    {hit.doc.part_title} · {hit.doc.paper_title}
                                </p>
                                <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-ub-text-soft">
                                    {hit.snippet.map((part, partIndex) =>
                                        part.hit ? (
                                            <mark key={partIndex} className="ub-term">
                                                {part.text}
                                            </mark>
                                        ) : (
                                            <span key={partIndex}>{part.text}</span>
                                        ),
                                    )}
                                </p>
                            </button>
                        );
                    })
                )}
            </div>

            <div className="hidden items-center justify-between border-t border-ub-border px-4 py-2 text-[10.5px] text-ub-muted sm:flex">
                <span className="flex items-center gap-1.5">
                    <Kbd>↑</Kbd>
                    <Kbd>↓</Kbd> navigate
                    <span className="px-1">·</span>
                    <Kbd>↵</Kbd> open
                </span>
                <span className="flex items-center gap-1.5">
                    <Kbd>esc</Kbd> close
                </span>
            </div>
            {!indexReady && mode === 'text' && (
                <button
                    onClick={() => toast('The index is built once per session; results appear as it finishes.', 'info')}
                    className="absolute right-2 bottom-1 flex h-11 w-11 items-center justify-center rounded-full text-ub-muted hover:text-ub-text sm:hidden"
                    aria-label="About the search index"
                >
                    <Icon name="info" size={14} />
                </button>
            )}
        </Modal>
    );
}
