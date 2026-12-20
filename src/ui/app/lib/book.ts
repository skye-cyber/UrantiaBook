/**
 * Book content repository.
 *
 * Content is read through the Rust command on Tauri and fetched from
 * `src/assets/files` in browser preview mode. Part documents are cached for
 * the session; the combined document (used by search) is cached separately.
 */

import type { BookData, Paper, Part, PartMeta, Section, SectionLocation, SectionRef } from '../types';
import { isTauri } from './env';
import { ubook } from '../../../common/ubook';

const PART_FILES: Record<number, string> = {
    0: 'FN-foreword_structured.json',
    1: 'FN-central_superuniverses_structured.json',
    2: 'FN-Local_Universe_structured.json',
    3: 'FN-History_of_Urantia_structured.json',
    4: 'FN-Life_and_Teachings_of_Jesus_structured.json',
};

export const COMBINED_FILE = 'FN-Combined_Structured_UB.json';

export const PART_META: PartMeta[] = [
    {
        id: 0,
        title: 'Foreword',
        shortTitle: 'Foreword',
        subtitle: 'The introduction: God, divinity, personality and the cosmos.',
        paperRange: [0, 0],
        paperCount: 1,
        accent: '#A47B2C',
    },
    {
        id: 1,
        title: 'The Central and Superuniverses',
        shortTitle: 'Central & Superuniverses',
        subtitle: 'The Paradise Trinity, the central universe and the superuniverses.',
        paperRange: [1, 31],
        paperCount: 31,
        accent: '#33477F',
    },
    {
        id: 2,
        title: 'The Local Universe',
        shortTitle: 'Local Universe',
        subtitle: 'Creator Sons, the local universe and its administration.',
        paperRange: [32, 56],
        paperCount: 25,
        accent: '#2E6F6B',
    },
    {
        id: 3,
        title: 'The History of Urantia',
        shortTitle: 'History of Urantia',
        subtitle: 'Our world: its origin, its religions and its civilizations.',
        paperRange: [57, 119],
        paperCount: 63,
        accent: '#A05A3C',
    },
    {
        id: 4,
        title: 'The Life and Teachings of Jesus',
        shortTitle: 'Life & Teachings of Jesus',
        subtitle: 'Michael of Nebadon on Urantia, from birth to ascension.',
        paperRange: [120, 196],
        paperCount: 77,
        accent: '#6B4A78',
    },
];

export function partMeta(partId: number): PartMeta {
    return PART_META.find((p) => p.id === partId) ?? PART_META[0];
}

export function partIdForPaper(paperId: number): number {
    if (paperId <= 0) return 0;
    if (paperId < 32) return 1;
    if (paperId < 57) return 2;
    if (paperId < 120) return 3;
    return 4;
}

async function readContentFile(filename: string): Promise<BookData | null> {
    if (isTauri()) {
        const data = await ubook.content.read(filename).catch(() => false as const);
        return data ? (data as unknown as BookData) : null;
    }

    // Browser preview: Vite serves the source assets directory.
    try {
        const url = new URL(`src/assets/files/${filename}`, document.baseURI);
        const response = await fetch(url);
        if (!response.ok) return null;
        return (await response.json()) as BookData;
    } catch {
        return null;
    }
}

const partCache = new Map<number, Promise<Part | null>>();

export function loadPart(partId: number): Promise<Part | null> {
    if (!partCache.has(partId)) {
        const file = PART_FILES[partId];
        partCache.set(
            partId,
            file ? readContentFile(file).then((data) => data?.parts?.[0] ?? null) : Promise.resolve(null),
        );
    }
    return partCache.get(partId)!;
}

let combinedCache: Promise<Part[]> | null = null;

export function loadCombined(): Promise<Part[]> {
    if (!combinedCache) {
        combinedCache = readContentFile(COMBINED_FILE).then((data) => data?.parts ?? []);
    }
    return combinedCache;
}

export interface LocatedSection {
    part: Part;
    paper: Paper;
    section: Section;
}

export function findSection(parts: Part[], ref: SectionRef): LocatedSection | null {
    const part = parts.find((p) => p.id === ref.partId);
    const paper = part?.papers.find((p) => p.paper_id === ref.paperId);
    const section = paper?.sections.find((s) => s.section_number === ref.sectionNumber);
    if (!part || !paper || !section) return null;
    return { part, paper, section };
}

export async function resolveSection(ref: SectionRef): Promise<LocatedSection | null> {
    const part = await loadPart(ref.partId);
    if (!part) return null;
    return findSection([part], ref);
}

export function locationOf(part: Part, paper: Paper, section: Section): SectionLocation {
    return {
        partId: part.id,
        paperId: paper.paper_id,
        sectionNumber: section.section_number,
        partTitle: partMeta(part.id).title,
        paperTitle: paper.title,
        sectionTitle: section.title,
    };
}

/** Flatten every section of a part (foreword included) into locations. */
export function sectionIndex(part: Part): SectionLocation[] {
    const out: SectionLocation[] = [];
    for (const paper of part.papers) {
        for (const section of paper.sections) {
            out.push(locationOf(part, paper, section));
        }
    }
    return out;
}

export function sameRef(a: SectionRef | null | undefined, b: SectionRef | null | undefined): boolean {
    if (!a || !b) return false;
    return (
        a.partId === b.partId &&
        a.paperId === b.paperId &&
        a.sectionNumber === b.sectionNumber
    );
}

export function refKey(ref: SectionRef): string {
    return `${ref.partId}-${ref.paperId}-${ref.sectionNumber}`;
}

/** Human label for a paper: "Foreword" or "Paper 132". */
export function paperLabel(paperId: number): string {
    return paperId === 0 ? 'Foreword' : `Paper ${paperId}`;
}

export function sectionLabel(section: Section): string {
    return section.section_number === 0
        ? section.title
        : `${section.section_number}. ${section.title}`;
}

/** Portion of the book completed, 0..1, based on paper position. */
export function refProgress(ref: SectionRef, sectionCount = 0, sectionIndexInPaper = 0): number {
    const totalPapers = 197;
    const paperFraction = ref.paperId / totalPapers;
    const sectionFraction = sectionCount > 0 ? sectionIndexInPaper / sectionCount / totalPapers : 0;
    return Math.min(1, Math.max(0, paperFraction + sectionFraction));
}

/** Previous/next section, continuing across paper and part boundaries. */
export async function neighborSections(
    ref: SectionRef,
): Promise<{ previous: SectionLocation | null; next: SectionLocation | null }> {
    const result: { previous: SectionLocation | null; next: SectionLocation | null } = {
        previous: null,
        next: null,
    };
    const part = await loadPart(ref.partId);
    if (!part) return result;

    const paperIndex = part.papers.findIndex((paper) => paper.paper_id === ref.paperId);
    const paper = part.papers[paperIndex];
    if (!paper) return result;
    const sectionIndex = paper.sections.findIndex((s) => s.section_number === ref.sectionNumber);

    const inPart = (pi: number, si: number): SectionLocation | null => {
        const p = part.papers[pi];
        const s = p?.sections[si];
        return p && s ? locationOf(part, p, s) : null;
    };

    if (sectionIndex > 0) {
        result.previous = inPart(paperIndex, sectionIndex - 1);
    } else if (paperIndex > 0) {
        const prevPaper = part.papers[paperIndex - 1];
        result.previous = inPart(paperIndex - 1, prevPaper.sections.length - 1);
    } else if (ref.partId > 0) {
        const previousPart = await loadPart(ref.partId - 1);
        const lastPaper = previousPart?.papers[previousPart.papers.length - 1];
        const lastSection = lastPaper?.sections[lastPaper.sections.length - 1];
        if (previousPart && lastPaper && lastSection) {
            result.previous = locationOf(previousPart, lastPaper, lastSection);
        }
    }

    if (sectionIndex >= 0 && sectionIndex < paper.sections.length - 1) {
        result.next = inPart(paperIndex, sectionIndex + 1);
    } else if (paperIndex < part.papers.length - 1) {
        result.next = inPart(paperIndex + 1, 0);
    } else if (ref.partId < 4) {
        const nextPart = await loadPart(ref.partId + 1);
        const firstPaper = nextPart?.papers[0];
        const firstSection = firstPaper?.sections[0];
        if (nextPart && firstPaper && firstSection) {
            result.next = locationOf(nextPart, firstPaper, firstSection);
        }
    }

    return result;
}

export async function firstSectionOfPart(partId: number): Promise<SectionLocation | null> {
    const part = await loadPart(partId);
    const paper = part?.papers[0];
    const section = paper?.sections[0];
    return part && paper && section ? locationOf(part, paper, section) : null;
}

export async function randomSection(): Promise<SectionLocation | null> {
    const partId = Math.floor(Math.random() * 5);
    const part = await loadPart(partId);
    if (!part) return null;
    const paper = part.papers[Math.floor(Math.random() * part.papers.length)];
    const section = paper?.sections[Math.floor(Math.random() * (paper?.sections.length || 1))];
    return paper && section ? locationOf(part, paper, section) : null;
}
