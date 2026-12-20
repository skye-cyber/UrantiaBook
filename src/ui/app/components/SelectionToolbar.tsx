/**
 * Floating selection actions: highlight (4 colours), note and copy.
 *
 * The selected range is measured against the paragraph's plain text so the
 * saved highlight survives re-rendering and font changes. Highlights are only
 * offered for selections inside a single paragraph.
 */

import { useCallback, useEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { HighlightColor, SectionRef } from '../types';
import { useApp } from '../state/AppContext';
import { Icon } from './ui';
import type { NoteQuote } from './NoteComposer';

const COLORS: Array<{ value: HighlightColor; label: string; hex: string }> = [
    { value: 'amber', label: 'Amber', hex: '#F2C94C' },
    { value: 'sage', label: 'Sage', hex: '#9CCB9C' },
    { value: 'sky', label: 'Sky', hex: '#9CC4E4' },
    { value: 'rose', label: 'Rose', hex: '#E8A3A3' },
];

interface SelectionInfo {
    text: string;
    paragraph: string;
    start: number;
    length: number;
    singleParagraph: boolean;
    rect: { top: number; left: number; width: number; bottom: number };
}

function elementFor(node: Node | null): HTMLElement | null {
    if (!node) return null;
    return node.nodeType === Node.ELEMENT_NODE
        ? (node as HTMLElement)
        : node.parentElement;
}

export function SelectionToolbar({
    containerRef,
    sectionRef,
    onNote,
}: {
    containerRef: RefObject<HTMLElement | null>;
    sectionRef: SectionRef | null;
    onNote: (quote: NoteQuote) => void;
}) {
    const { addHighlight, toast } = useApp();
    const [info, setInfo] = useState<SelectionInfo | null>(null);

    const clearSelection = useCallback(() => {
        window.getSelection()?.removeAllRanges();
        setInfo(null);
    }, []);

    const readSelection = useCallback(() => {
        const container = containerRef.current;
        const selection = window.getSelection();
        if (!container || !selection || selection.isCollapsed || selection.rangeCount === 0) {
            setInfo(null);
            return;
        }
        const range = selection.getRangeAt(0);
        if (!container.contains(range.commonAncestorContainer)) {
            setInfo(null);
            return;
        }

        const raw = selection.toString();
        const text = raw.trim();
        if (!text) {
            setInfo(null);
            return;
        }

        const startText = elementFor(range.startContainer)?.closest('[data-para-text]');
        const endText = elementFor(range.endContainer)?.closest('[data-para-text]');
        const paraElement = startText?.closest('[data-para]') as HTMLElement | null;
        const paragraph = paraElement?.dataset.para ?? '';
        const singleParagraph = Boolean(startText && startText === endText);

        let start = 0;
        if (singleParagraph && startText) {
            const prefix = document.createRange();
            prefix.selectNodeContents(startText);
            prefix.setEnd(range.startContainer, range.startOffset);
            start = prefix.toString().length + (raw.length - raw.trimStart().length);
        }

        const rect = range.getBoundingClientRect();
        setInfo({
            text,
            paragraph,
            start,
            length: text.length,
            singleParagraph,
            rect: { top: rect.top, left: rect.left, width: rect.width, bottom: rect.bottom },
        });
    }, [containerRef]);

    useEffect(() => {
        let timer: number | undefined;
        const queue = () => {
            window.clearTimeout(timer);
            timer = window.setTimeout(readSelection, 120);
        };
        const hide = () => setInfo(null);
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') hide();
        };

        document.addEventListener('selectionchange', queue);
        document.addEventListener('mouseup', queue);
        document.addEventListener('touchend', queue);
        document.addEventListener('keyup', queue);
        document.addEventListener('keydown', onKeyDown);
        window.addEventListener('scroll', hide, true);

        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('selectionchange', queue);
            document.removeEventListener('mouseup', queue);
            document.removeEventListener('touchend', queue);
            document.removeEventListener('keyup', queue);
            document.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('scroll', hide, true);
        };
    }, [readSelection]);

    if (!info || !sectionRef) return null;

    const saveHighlight = async (color: HighlightColor) => {
        if (!info.singleParagraph || !info.paragraph) {
            toast('Select text within a single paragraph to highlight', 'info');
            return;
        }
        await addHighlight({
            ref: sectionRef,
            paragraph: info.paragraph,
            text: info.text,
            color,
            start: info.start,
            length: info.length,
        });
        clearSelection();
    };

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(info.text);
            toast('Copied to clipboard', 'success');
        } catch {
            toast('Could not copy the text', 'error');
        }
        clearSelection();
    };

    const copyCitation = async () => {
        try {
            await navigator.clipboard.writeText(
                `${info.text}\n\n— The Urantia Book, ${info.paragraph}`,
            );
            toast('Copied with reference', 'success');
        } catch {
            toast('Could not copy the text', 'error');
        }
        clearSelection();
    };

    const addNote = () => {
        onNote({ text: info.text, paragraph: info.paragraph, ref: sectionRef });
        setInfo(null);
    };

    // Compact on desktop, finger-sized on phones.
    const colorButtons = COLORS.map((color) => (
        <button
            key={color.value}
            type="button"
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => void saveHighlight(color.value)}
            aria-label={`Highlight ${color.label}`}
            title={
                info.singleParagraph
                    ? `Highlight ${color.label.toLowerCase()}`
                    : 'Select text within one paragraph to highlight'
            }
            className={`flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ub-primary sm:h-8 sm:w-8 ${
                info.singleParagraph ? '' : 'opacity-40'
            }`}
        >
            <span
                className="h-5 w-5 rounded-full border border-black/15 sm:h-4 sm:w-4"
                style={{ backgroundColor: color.hex }}
            />
        </button>
    ));

    const textActionClass =
        'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-[11.5px] font-medium text-ub-text-soft hover:bg-ub-surface-sunken hover:text-ub-text sm:h-8 sm:flex-none';

    const textButtons = (
        <>
            <button
                type="button"
                onPointerDown={(event) => event.preventDefault()}
                onClick={addNote}
                className={textActionClass}
            >
                <Icon name="note" size={14} /> Note
            </button>
            <button
                type="button"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => void copy()}
                className={textActionClass}
            >
                <Icon name="copy" size={14} /> Copy
            </button>
            <button
                type="button"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => void copyCitation()}
                title="Copy the passage with its reference"
                className={textActionClass}
            >
                <Icon name="quote" size={14} /> Cite
            </button>
        </>
    );

    return createPortal(
        <>
            {/* Desktop: floating above the selection */}
            <div
                className="ub-animate-up fixed z-[110] hidden items-center gap-1 rounded-full border border-ub-border bg-ub-surface-raised px-2 py-1.5 shadow-ub-lg sm:flex"
                style={{
                    top: Math.max(8, info.rect.top - 52),
                    left: Math.min(
                        window.innerWidth - 150,
                        Math.max(150, info.rect.left + info.rect.width / 2),
                    ),
                    transform: 'translateX(-50%)',
                }}
            >
                <div className="flex items-center" role="group" aria-label="Highlight colour">
                    {colorButtons}
                </div>
                <span className="mx-0.5 h-5 w-px bg-ub-border" aria-hidden="true" />
                {textButtons}
            </div>

            {/* Mobile: docked above the safe area, two comfortable rows */}
            <div
                className="ub-animate-up fixed inset-x-0 bottom-0 z-[110] flex flex-col gap-1 border-t border-ub-border bg-ub-surface-raised px-3 pt-1.5 pb-[calc(var(--safe-bottom)+6px)] shadow-ub-lg sm:hidden"
                role="toolbar"
                aria-label="Selection actions"
            >
                <div className="flex items-center justify-between">
                    <div className="flex items-center" role="group" aria-label="Highlight colour">
                        {colorButtons}
                    </div>
                    <button
                        type="button"
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={clearSelection}
                        aria-label="Dismiss selection actions"
                        className="flex h-11 w-11 items-center justify-center rounded-full text-ub-muted hover:text-ub-text"
                    >
                        <Icon name="close" size={16} />
                    </button>
                </div>
                <div className="flex items-center gap-1">{textButtons}</div>
            </div>
        </>,
        document.body,
    );
}
