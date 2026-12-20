/**
 * Shared types for the redesigned Urantia Book app.
 *
 * Book shapes mirror the bundled JSON in `src/assets/files`:
 *   Part -> papers -> sections -> paragraphs
 */

export interface Paragraph {
    paragraph_number: string;
    text: string;
}

export interface Section {
    section_number: number;
    title: string;
    paragraphs: Paragraph[];
}

export interface Paper {
    paper_id: number;
    title: string;
    sections: Section[];
}

export interface Part {
    id: number;
    title: string;
    range?: number[];
    papers: Paper[];
}

export interface BookData {
    parts: Part[];
}

export interface SectionRef {
    partId: number;
    paperId: number;
    sectionNumber: number;
}

export interface SectionLocation extends SectionRef {
    partTitle: string;
    paperTitle: string;
    sectionTitle: string;
}

export interface ReadingEntry extends SectionLocation {
    updatedAt: number;
}

export interface Progress {
    ref: SectionRef;
    scrollRatio: number;
    updatedAt: number;
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type ReadingTheme = 'paper' | 'sepia' | 'night' | 'ink';
export type ReaderFont = 'serif' | 'sans';
export type SearchMode = 'text' | 'titles';

export interface Settings {
    appearance: {
        theme: ThemeMode;
        reducedMotion: boolean;
    };
    reader: {
        fontSize: number;
        lineHeight: number;
        fontFamily: ReaderFont;
        justifyText: boolean;
        theme: ReadingTheme;
        maxWidth: number;
    };
    search: {
        defaultMode: SearchMode;
        saveHistory: boolean;
    };
    audio: {
        speed: number;
    };
}

export type HighlightColor = 'amber' | 'sage' | 'sky' | 'rose';

export interface Highlight {
    id: string;
    ref: SectionRef;
    paragraph: string;
    text: string;
    color: HighlightColor;
    createdAt: number;
    /** Character offset of the highlight inside the paragraph's plain text. */
    start: number;
    /** Length of the highlighted text. */
    length: number;
}

/** Native bookmark/favourite records (numbers arrive as strings from Rust). */
export interface CollectionItem {
    part_id: number | string;
    paper_id: number | string;
    section_number: number | string;
    section_title?: string;
    part_name?: string;
    addedAt?: string;
    id?: string;
}

export interface NoteRecord {
    timestamp: string;
    title?: string;
    comment?: string;
    text?: string;
    content?: string;
    ref?: SectionRef;
    paragraph?: string;
    [key: string]: unknown;
}

export type SavedTab = 'bookmarks' | 'favourites' | 'notes' | 'highlights';

export type View =
    | { name: 'home' }
    | { name: 'read' }
    | { name: 'saved'; tab?: SavedTab }
    | { name: 'settings' };

export interface SearchDoc {
    id: string;
    part_id: number;
    part_title: string;
    paper_id: number;
    paper_title: string;
    section_number: number;
    section_title: string;
    paragraph_number: string;
    content: string;
}

export interface SearchHit {
    doc: SearchDoc;
    score: number;
    snippet: SnippetPart[];
}

export interface SnippetPart {
    text: string;
    hit: boolean;
}

export interface PartMeta {
    id: number;
    title: string;
    shortTitle: string;
    subtitle: string;
    paperRange: [number, number];
    paperCount: number;
    accent: string;
}
