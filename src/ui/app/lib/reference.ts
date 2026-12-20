/**
 * Reference parsing for direct navigation.
 *
 * Accepts the citation forms readers already use:
 *   "32", "32:2", "32:2.3", "paper 32", "§ 32:2.3"
 * The number before the colon is the paper, then section, then paragraph.
 */

import type { SectionRef } from '../types';
import { partIdForPaper } from './book';

export interface ParsedReference {
    paperId: number;
    sectionNumber: number | null;
    paragraphNumber: number | null;
    label: string;
}

export function parseReference(input: string): ParsedReference | null {
    const cleaned = input
        .trim()
        .replace(/^§\s*/, '')
        .replace(/^paper\s+/i, '')
        // Tolerate "32 : 2 . 3" as well as "32:2.3".
        .replace(/\s*([:.])\s*/g, '$1');
    const match = cleaned.match(/^(\d{1,3})(?::(\d{1,3})(?:\.(\d{1,3}))?)?$/);
    if (!match) return null;

    const paperId = Number(match[1]);
    if (!Number.isInteger(paperId) || paperId > 196) return null;

    const sectionNumber = match[2] !== undefined ? Number(match[2]) : null;
    const paragraphNumber = match[3] !== undefined ? Number(match[3]) : null;

    const label =
        `Paper ${paperId}` +
        (sectionNumber !== null ? ` · Section ${sectionNumber}` : '') +
        (paragraphNumber !== null ? `.${paragraphNumber}` : '');

    return { paperId, sectionNumber, paragraphNumber, label };
}

export function referenceToRef(reference: ParsedReference): SectionRef {
    return {
        partId: partIdForPaper(reference.paperId),
        paperId: reference.paperId,
        sectionNumber: reference.sectionNumber ?? 0,
    };
}

/** Paragraph reference ("32:2.3") when the query included a paragraph. */
export function referenceParagraph(reference: ParsedReference): string | undefined {
    if (reference.paragraphNumber === null) return undefined;
    return `${reference.paperId}:${reference.sectionNumber ?? 0}.${reference.paragraphNumber}`;
}
