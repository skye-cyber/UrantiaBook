/**
 * Highlight rendering helpers.
 *
 * Highlights are stored as a character range inside a paragraph's plain text,
 * so they survive re-rendering, font changes and theme changes.
 */

import type { Highlight, HighlightColor } from '../types';

export interface TextSegment {
    text: string;
    color?: HighlightColor;
}

/** Split a paragraph into plain and highlighted segments. */
export function buildSegments(text: string, highlights: Highlight[]): TextSegment[] {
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

    const segments: TextSegment[] = [];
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
