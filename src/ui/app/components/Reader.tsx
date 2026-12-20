/**
 * The reading surface.
 *
 * Owns section loading, scroll restoration (resume), progress persistence,
 * paragraph rendering with highlights, the selection toolbar and
 * previous/next navigation.
 */

import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
} from 'react';
import type { Highlight, HighlightColor, Paragraph, SectionLocation } from '../types';
import {
    findSection,
    loadPart,
    neighborSections,
    sameRef,
    type LocatedSection,
} from '../lib/book';
import { isTauri } from '../lib/env';
import { useApp } from '../state/AppContext';
import { Button, DialogHeader, EmptyState, Icon, Modal, Spinner } from './ui';
import { TypographyMenu } from './TypographyMenu';
import { SelectionToolbar } from './SelectionToolbar';
import { NoteComposer, type NoteQuote } from './NoteComposer';
import { ReadAloudBar } from './ReadAloudBar';

interface Segment {
    text: string;
    color?: HighlightColor;
}

/** Split a paragraph into plain and highlighted segments. */
export function buildSegments(text: string, highlights: Highlight[]): Segment[] {
    const ranges = highlights
        .map((highlight) => {
            const start =
                typeof highlight.start === 'number' && highlight.start >= 0
                    ? highlight.start
                    : text.indexOf(highlight.text);
            const length =
                typeof highlight.length === 'number' && highlight.length > 0
                    ? highlight.length
                    : highlight.text.length;
            return { start, end: start + length, color: highlight.color };
        })
        .filter((range) => range.start >= 0 && range.end > range.start && range.end <= text.length)
        .sort((a, b) => a.start - b.start);

    const segments: Segment[] = [];
    let cursor = 0;
    for (const range of ranges) {
        if (range.start < cursor) continue; // overlapping highlight: keep the first
        if (range.start > cursor) segments.push({ text: text.slice(cursor, range.start) });
        segments.push({ text: text.slice(range.start, range.end), color: range.color });
        cursor = range.end;
    }
    if (cursor < text.length) segments.push({ text: text.slice(cursor) });
    return segments.length > 0 ? segments : [{ text }];
}

/**
 * Render plain text, styling bracketed attribution notes like
 * "[Presented by a Divine Counselor of Uversa.]" as secondary text.
 * The characters themselves are preserved so highlight offsets stay valid.
 */
function plainWithAttributions(text: string, keyPrefix: string) {
    return text.split(/(\[[^\]]+\])/g).map((chunk, index) =>
        chunk.startsWith('[') && chunk.endsWith(']') ? (
            <span key={`${keyPrefix}-${index}`} className="ub-attribution">
                {chunk}
            </span>
        ) : (
            <span key={`${keyPrefix}-${index}`}>{chunk}</span>
        ),
    );
}

/** Escape a value used inside an attribute selector. */
function attributeValue(value: string): string {
    return value.replace(/["\\]/g, (match) => `\\${match}`);
}

function ParagraphView({ paragraph, highlights }: { paragraph: Paragraph; highlights: Highlight[] }) {
    const segments = useMemo(
        () => buildSegments(paragraph.text, highlights),
        [paragraph.text, highlights],
    );
    return (
        <p className="ub-para" data-para={paragraph.paragraph_number}>
            <span className="ub-para-ref mr-2 align-baseline">{paragraph.paragraph_number}</span>
            <span className="ub-para-text" data-para-text>
                {segments.map((segment, index) =>
                    segment.color ? (
                        <mark key={index} className="ub-mark" data-color={segment.color}>
                            {segment.text}
                        </mark>
                    ) : (
                        plainWithAttributions(segment.text, String(index))
                    ),
                )}
            </span>
        </p>
    );
}

export function Reader() {
    const {
        current,
        openSection,
        pendingScroll,
        clearPendingScroll,
        updateProgress,
        settings,
        setSetting,
        isFavourite,
        toggleFavourite,
        highlights,
        navigate,
        focusMode,
        setFocusMode,
    } = useApp();

    const [located, setLocated] = useState<LocatedSection | null>(null);
    const [loading, setLoading] = useState(false);
    const [neighbors, setNeighbors] = useState<{
        previous: SectionLocation | null;
        next: SectionLocation | null;
    }>({ previous: null, next: null });
    const [typographyOpen, setTypographyOpen] = useState(false);
    const [paperContentsOpen, setPaperContentsOpen] = useState(false);
    const [noteQuote, setNoteQuote] = useState<NoteQuote | null>(null);

    const scrollRef = useRef<HTMLDivElement>(null);
    const articleRef = useRef<HTMLElement>(null);
    const progressBarRef = useRef<HTMLDivElement>(null);
    const lastRatio = useRef(0);
    const lastContextSave = useRef(0);
    const rafId = useRef(0);

    // ---- load the section ------------------------------------------------
    useEffect(() => {
        let cancelled = false;
        if (!current) {
            setLocated(null);
            return;
        }
        setLoading(true);
        loadPart(current.partId)
            .then((part) => {
                if (cancelled) return;
                setLocated(part ? findSection([part], current) : null);
                setLoading(false);
            })
            .catch(() => {
                if (cancelled) return;
                setLocated(null);
                setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [current?.partId, current?.paperId, current?.sectionNumber]);

    // Keep the window title accurate after a resume as well as a navigation.
    useEffect(() => {
        if (located) document.title = `${located.section.title} · Urantia`;
    }, [located]);

    // Close transient editors when the section changes.
    useEffect(() => {
        setNoteQuote(null);
        setPaperContentsOpen(false);
    }, [current?.partId, current?.paperId, current?.sectionNumber]);

    // ---- neighbours ------------------------------------------------------
    useEffect(() => {
        if (!current) return;
        let cancelled = false;
        void neighborSections(current).then((result) => {
            if (!cancelled) setNeighbors(result);
        });
        return () => {
            cancelled = true;
        };
    }, [current]);

    // ---- restore the saved position -------------------------------------
    useLayoutEffect(() => {
        const scroller = scrollRef.current;
        if (!located || !pendingScroll || !scroller || !current) return;
        // Guard against restoring a position into the previous section while
        // the new one is still loading.
        if (
            located.part.id !== current.partId ||
            located.paper.paper_id !== current.paperId ||
            located.section.section_number !== current.sectionNumber
        ) {
            return;
        }
        const frame = requestAnimationFrame(() => {
            if (pendingScroll.paragraph) {
                const target = scroller.querySelector<HTMLElement>(
                    `[data-para="${attributeValue(pendingScroll.paragraph)}"]`,
                );
                if (target) {
                    const top =
                        target.getBoundingClientRect().top -
                        scroller.getBoundingClientRect().top +
                        scroller.scrollTop -
                        24;
                    scroller.scrollTop = Math.max(0, top);
                } else {
                    scroller.scrollTop =
                        pendingScroll.ratio * Math.max(0, scroller.scrollHeight - scroller.clientHeight);
                }
            } else {
                scroller.scrollTop =
                    pendingScroll.ratio * Math.max(0, scroller.scrollHeight - scroller.clientHeight);
            }
            const max = scroller.scrollHeight - scroller.clientHeight;
            lastRatio.current = max > 0 ? scroller.scrollTop / max : 0;
            if (progressBarRef.current) {
                progressBarRef.current.style.transform = `scaleX(${lastRatio.current})`;
            }
            updateProgress(current, lastRatio.current);
            clearPendingScroll();
        });
        return () => cancelAnimationFrame(frame);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [located, pendingScroll?.token]);

    // ---- persist the position -------------------------------------------
    const onScroll = useCallback(() => {
        const scroller = scrollRef.current;
        if (!scroller || !current) return;
        const max = scroller.scrollHeight - scroller.clientHeight;
        lastRatio.current = max > 0 ? scroller.scrollTop / max : 0;
        if (rafId.current) return;
        rafId.current = requestAnimationFrame(() => {
            rafId.current = 0;
            if (progressBarRef.current) {
                progressBarRef.current.style.transform = `scaleX(${lastRatio.current})`;
            }
            const now = Date.now();
            if (now - lastContextSave.current > 700) {
                lastContextSave.current = now;
                updateProgress(current, lastRatio.current);
            }
        });
    }, [current, updateProgress]);

    // Save the position when leaving the section or the screen.
    useEffect(() => {
        const activeRef = current;
        return () => {
            if (activeRef) updateProgress(activeRef, lastRatio.current);
        };
    }, [current, updateProgress]);

    // ---- keyboard navigation --------------------------------------------
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
            const target = event.target as HTMLElement | null;
            if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
            if (typographyOpen || noteQuote) return;

            if (event.key === 'Escape' && focusMode) {
                event.preventDefault();
                setFocusMode(false);
            } else if (event.key === 'ArrowRight' && neighbors.next) {
                event.preventDefault();
                void openSection(neighbors.next);
            } else if (event.key === 'ArrowLeft' && neighbors.previous) {
                event.preventDefault();
                void openSection(neighbors.previous);
            } else if (event.key === '+' || event.key === '=') {
                event.preventDefault();
                setSetting('reader', { fontSize: Math.min(30, settings.reader.fontSize + 1) });
            } else if (event.key === '-') {
                event.preventDefault();
                setSetting('reader', { fontSize: Math.max(15, settings.reader.fontSize - 1) });
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [
        neighbors,
        openSection,
        setSetting,
        settings.reader.fontSize,
        typographyOpen,
        noteQuote,
        focusMode,
        setFocusMode,
    ]);

    if (!current) {
        return (
            <div className="flex h-full items-center justify-center">
                <EmptyState
                    icon="book"
                    title="Nothing open yet"
                    body="Choose a paper from the contents, or search for a passage."
                    action={
                        <Button variant="primary" onClick={() => navigate({ name: 'home' })}>
                            Browse the book
                        </Button>
                    }
                />
            </div>
        );
    }

    if (loading) {
        return (
            <div className="flex h-full items-center justify-center text-ub-muted">
                <Spinner size={22} />
            </div>
        );
    }

    if (!located) {
        return (
            <div className="flex h-full items-center justify-center">
                <EmptyState
                    icon="alert"
                    title="Section not found"
                    body="The content could not be loaded. Choose another section."
                    action={
                        <Button variant="secondary" onClick={() => navigate({ name: 'home' })}>
                            Back to home
                        </Button>
                    }
                />
            </div>
        );
    }

    const { paper, section } = located;
    const heading = section.section_number === 0 ? paper.title : section.title;
    const sectionPosition =
        paper.sections.findIndex((item) => item.section_number === section.section_number) + 1;
    const showPaperTitle = heading !== paper.title;
    const favourited = isFavourite(current);
    const sectionHighlights = highlights.filter((highlight) => sameRef(highlight.ref, current));

    // Approximate the reading measure in px so header, text and footer align.
    const measurePx = Math.min(760, Math.round(settings.reader.maxWidth * settings.reader.fontSize * 0.51));
    const readingStyle: CSSProperties = {
        maxWidth: measurePx,
        ['--reading-size' as string]: `${settings.reader.fontSize}px`,
        ['--reading-leading' as string]: String(settings.reader.lineHeight),
        ['--reading-measure' as string]: `${measurePx}px`,
    };
    const frameStyle: CSSProperties = { maxWidth: measurePx };

    const paperButton =
        'flex h-11 w-11 items-center justify-center rounded-ub-sm text-ub-paper-text/70 transition-colors ub-paper-hover hover:text-ub-paper-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current sm:h-9 sm:w-9';

    return (
        <div className="relative flex h-full min-h-0 flex-col">
            <div className="absolute inset-x-0 top-0 z-10 h-[2px] bg-ub-border/40" aria-hidden="true">
                <div
                    ref={progressBarRef}
                    className="h-full origin-left bg-ub-accent"
                    style={{ transform: 'scaleX(0)' }}
                />
            </div>

            {focusMode && (
                <button
                    onClick={() => setFocusMode(false)}
                    className="fixed top-[calc(var(--safe-top)+10px)] right-3 z-30 flex h-10 items-center gap-1.5 rounded-full border border-ub-border bg-ub-surface-raised/95 px-3.5 text-[11.5px] font-medium text-ub-text shadow-ub-md backdrop-blur"
                >
                    <Icon name="close" size={13} /> Exit focus
                </button>
            )}

            <div
                ref={scrollRef}
                onScroll={onScroll}
                data-reader-scroll
                className="ub-fade-scroll-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain"
            >
                <div className="mx-auto w-full max-w-[860px] px-0 sm:px-6 sm:py-7">
                    <div
                        data-reading-theme={settings.reader.theme}
                        className="flex min-h-full flex-col bg-ub-paper text-ub-paper-text sm:rounded-ub-xl sm:border sm:border-ub-paper-border sm:shadow-ub-md"
                    >
                        <header className="mx-auto w-full px-5 pt-6 sm:px-10 sm:pt-9" style={frameStyle}>
                            <div className="flex items-start justify-between gap-3">
                                <h1 className="mt-1 font-ub-display text-[27px] leading-[1.15] font-semibold tracking-tight sm:text-[32px]">
                                    {heading}
                                </h1>
                                <div className="flex shrink-0 items-center gap-0.5 pt-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setFocusMode(!focusMode)}
                                        aria-label={focusMode ? 'Exit focus mode' : 'Focus mode'}
                                        aria-pressed={focusMode}
                                        title={focusMode ? 'Exit focus mode' : 'Focus mode'}
                                        className={paperButton}
                                    >
                                        <Icon name={focusMode ? 'close' : 'eye'} size={17} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setTypographyOpen(true)}
                                        aria-label="Reading appearance"
                                        title="Reading appearance"
                                        className={paperButton}
                                    >
                                        <Icon name="type" size={17} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void toggleFavourite(current, current)}
                                        aria-label={favourited ? 'Remove from favourites' : 'Add to favourites'}
                                        aria-pressed={favourited}
                                        title={favourited ? 'Remove from favourites' : 'Add to favourites'}
                                        className={`${paperButton} ${favourited ? 'text-ub-accent' : ''}`}
                                    >
                                        <Icon
                                            name="heart"
                                            size={17}
                                            className={favourited ? 'fill-current' : ''}
                                        />
                                    </button>
                                </div>
                            </div>
                            {showPaperTitle && (
                                <p className="mt-1.5 font-ub-display text-sm italic text-ub-paper-muted">
                                    {paper.title}
                                </p>
                            )}
                            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[10.5px] text-ub-paper-muted">
                                <button
                                    type="button"
                                    onClick={() => setPaperContentsOpen(true)}
                                    className="ub-paper-hover inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ub-paper-border px-2.5 font-medium transition-colors hover:text-ub-paper-text sm:min-h-8"
                                >
                                    <Icon name="list" size={12} />
                                    Paper contents
                                </button>
                                <span>
                                    Section {sectionPosition} of {paper.sections.length}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                    {section.paragraphs.filter((p) => p.text.trim()).length} paragraphs
                                </span>
                            </div>
                            <div className="mt-5 h-px bg-ub-paper-border" />
                        </header>

                        <article
                            ref={articleRef}
                            className="ub-reading mx-auto w-full flex-1 px-5 py-6 sm:px-10 sm:py-8"
                            style={readingStyle}
                            data-font={settings.reader.fontFamily}
                            data-justify={settings.reader.justifyText ? 'true' : 'false'}
                        >
                            <SelectionToolbar
                                containerRef={articleRef}
                                sectionRef={current}
                                onNote={setNoteQuote}
                            />
                            {section.paragraphs
                                .filter((paragraph) => paragraph.text.trim().length > 0)
                                .map((paragraph, index) => (
                                    <ParagraphView
                                        key={`${paragraph.paragraph_number}-${index}`}
                                        paragraph={paragraph}
                                        highlights={sectionHighlights.filter(
                                            (highlight) => highlight.paragraph === paragraph.paragraph_number,
                                        )}
                                    />
                                ))}
                        </article>

                        <footer className="mx-auto w-full px-5 pb-10 sm:px-10" style={frameStyle}>
                            <div className="mt-4 grid gap-2 border-t border-ub-paper-border pt-5 sm:grid-cols-2">
                                {neighbors.previous ? (
                                    <button
                                        onClick={() => void openSection(neighbors.previous!)}
                                        className="group flex min-h-16 items-center gap-3 rounded-ub-md border border-ub-paper-border px-3 py-2.5 text-left transition-colors ub-paper-hover"
                                    >
                                        <Icon
                                            name="arrow-left"
                                            size={16}
                                            className="shrink-0 text-ub-paper-muted"
                                        />
                                        <span className="min-w-0">
                                            <span className="block text-[9.5px] font-medium tracking-[0.12em] text-ub-paper-muted uppercase">
                                                Previous
                                            </span>
                                            <span className="block truncate font-ub-display text-[13px] font-medium">
                                                {neighbors.previous.sectionTitle}
                                            </span>
                                        </span>
                                    </button>
                                ) : (
                                    <span className="hidden sm:block" />
                                )}
                                {neighbors.next && (
                                    <button
                                        onClick={() => void openSection(neighbors.next!)}
                                        className="group flex min-h-16 items-center gap-3 rounded-ub-md border border-ub-paper-border px-3 py-2.5 text-left transition-colors ub-paper-hover sm:flex-row-reverse sm:text-right"
                                    >
                                        <Icon
                                            name="arrow-right"
                                            size={16}
                                            className="shrink-0 text-ub-paper-muted"
                                        />
                                        <span className="min-w-0">
                                            <span className="block text-[9.5px] font-medium tracking-[0.12em] text-ub-paper-muted uppercase">
                                                Next
                                            </span>
                                            <span className="block truncate font-ub-display text-[13px] font-medium">
                                                {neighbors.next.sectionTitle}
                                            </span>
                                        </span>
                                    </button>
                                )}
                            </div>
                            <p className="mt-6 text-center font-ub-mono text-[10px] text-ub-paper-muted">
                                The Urantia Book · {paper.paper_id === 0 ? 'Foreword' : `Paper ${paper.paper_id}`}
                            </p>
                        </footer>
                    </div>
                </div>
            </div>

            <Modal
                open={paperContentsOpen}
                onClose={() => setPaperContentsOpen(false)}
                labelledBy="paper-contents-title"
                variant="sheet"
                className="sm:max-w-lg"
            >
                <DialogHeader
                    id="paper-contents-title"
                    title={paper.title}
                    subtitle={
                        paper.paper_id === 0
                            ? `Foreword · ${paper.sections.length} sections`
                            : `Paper ${paper.paper_id} · ${paper.sections.length} sections`
                    }
                    icon="list"
                    onClose={() => setPaperContentsOpen(false)}
                />
                <ul className="min-h-0 overflow-y-auto overscroll-contain px-2 pt-1 pb-6">
                    {paper.sections.map((item) => {
                        const active = item.section_number === section.section_number;
                        return (
                            <li key={item.section_number}>
                                <button
                                    onClick={() => {
                                        setPaperContentsOpen(false);
                                        void openSection({
                                            partId: current.partId,
                                            paperId: paper.paper_id,
                                            sectionNumber: item.section_number,
                                        });
                                    }}
                                    aria-current={active ? 'page' : undefined}
                                    className={`flex min-h-11 w-full items-center gap-3 rounded-ub-sm px-3 py-2 text-left text-[13px] transition-colors ${
                                        active
                                            ? 'bg-ub-primary-soft font-medium text-ub-primary'
                                            : 'text-ub-text-soft hover:bg-ub-surface-sunken hover:text-ub-text'
                                    }`}
                                >
                                    <span className="w-6 shrink-0 font-ub-mono text-[10px] text-ub-muted">
                                        {item.section_number}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                                    {active && <Icon name="check" size={13} className="shrink-0" />}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </Modal>
            <TypographyMenu open={typographyOpen} onClose={() => setTypographyOpen(false)} />
            <NoteComposer quote={noteQuote} onClose={() => setNoteQuote(null)} />
            {isTauri() && <ReadAloudBar section={section} paperTitle={paper.title} />}
        </div>
    );
}
