/**
 * Search service.
 *
 * One Lunr index is built lazily, once per session, in batches that yield to
 * the event loop so the UI stays responsive. While the index is building (or
 * if it is unavailable) a plain substring scan provides instant results.
 * Section-title search is a direct scan and needs no index.
 */

import type { Part, SearchDoc, SearchHit, SearchMode, SnippetPart } from '../types';
import { loadCombined, partMeta } from './book';

// Lunr ships no type declarations; see `lunr.d.ts`.
import lunr from 'lunr';

const MAX_RESULTS = 60;
const BATCH_SIZE = 400;

let index: any = null;
let indexPromise: Promise<boolean> | null = null;

let docsPromise: Promise<SearchDoc[]> | null = null;
let docMap = new Map<string, SearchDoc>();

let progressValue = 0;
const progressListeners = new Set<(value: number) => void>();

const resultCache = new Map<string, SearchHit[]>();

export function flattenParts(parts: Part[]): SearchDoc[] {
    const docs: SearchDoc[] = [];
    for (const part of parts) {
        const meta = partMeta(part.id);
        for (const paper of part.papers) {
            for (const section of paper.sections) {
                for (const paragraph of section.paragraphs) {
                    if (!paragraph.text.trim()) continue;
                    docs.push({
                        id: `${part.id}-${paper.paper_id}-${section.section_number}-${paragraph.paragraph_number}`,
                        part_id: part.id,
                        part_title: meta.title,
                        paper_id: paper.paper_id,
                        paper_title: paper.title,
                        section_number: section.section_number,
                        section_title: section.title,
                        paragraph_number: paragraph.paragraph_number,
                        content: paragraph.text,
                    });
                }
            }
        }
    }
    return docs;
}

async function ensureDocs(): Promise<SearchDoc[]> {
    if (!docsPromise) {
        docsPromise = loadCombined().then((parts) => {
            const docs = flattenParts(parts);
            docMap = new Map(docs.map((doc) => [doc.id, doc]));
            return docs;
        });
    }
    return docsPromise;
}

function setProgress(value: number): void {
    progressValue = value;
    progressListeners.forEach((listener) => listener(value));
}

export function getIndexProgress(): number {
    return index ? 1 : progressValue;
}

export function isIndexReady(): boolean {
    return index !== null;
}

export function subscribeIndexProgress(listener: (value: number) => void): () => void {
    progressListeners.add(listener);
    listener(getIndexProgress());
    return () => {
        progressListeners.delete(listener);
    };
}

const yieldToMain = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Build the index once. Safe to call repeatedly; every caller shares the same
 * build. Resolves true when the index is usable.
 */
export async function ensureIndex(): Promise<boolean> {
    if (index) return true;
    if (indexPromise) return indexPromise;

    indexPromise = (async () => {
        try {
            const docs = await ensureDocs();
            if (docs.length === 0) return false;

            const builder = new lunr.Builder();
            builder.pipeline.add(lunr.trimmer, lunr.stopWordFilter, lunr.stemmer);
            builder.searchPipeline.add(lunr.stemmer);
            builder.ref('id');
            builder.field('content', { boost: 1 });
            builder.field('section_title', { boost: 6 });
            builder.field('paper_title', { boost: 4 });
            builder.field('part_title', { boost: 2 });

            for (let i = 0; i < docs.length; i += BATCH_SIZE) {
                for (const doc of docs.slice(i, i + BATCH_SIZE)) {
                    builder.add({
                        id: doc.id,
                        content: doc.content,
                        section_title: doc.section_title,
                        paper_title: doc.paper_title,
                        part_title: doc.part_title,
                    });
                }
                setProgress(Math.min(0.95, (i + BATCH_SIZE) / docs.length));
                await yieldToMain();
            }

            index = builder.build();
            setProgress(1);
            return true;
        } catch (err) {
            console.error('Search index build failed', err);
            indexPromise = null;
            return false;
        }
    })();

    return indexPromise;
}

function uniqueTerms(query: string): string[] {
    return Array.from(
        new Set(
            query
                .toLowerCase()
                .split(/[^\p{L}\p{N}]+/u)
                .filter((term) => term.length >= 2),
        ),
    );
}

/** Split text into plain and highlighted segments around the query terms. */
export function makeSnippet(text: string, query: string, radius = 110): SnippetPart[] {
    const terms = uniqueTerms(query).sort((a, b) => b.length - a.length);
    const lower = text.toLowerCase();

    let matchPos = -1;
    let matchLen = 0;
    for (const term of terms) {
        const pos = lower.indexOf(term);
        if (pos >= 0 && (matchPos < 0 || pos < matchPos)) {
            matchPos = pos;
            matchLen = term.length;
        }
    }

    const anchor = matchPos < 0 ? 0 : matchPos;
    const start = Math.max(0, anchor - radius);
    const end = Math.min(text.length, anchor + matchLen + radius * 2);
    const windowText = `${start > 0 ? '… ' : ''}${text.slice(start, end)}${end < text.length ? ' …' : ''}`;

    if (terms.length === 0) return [{ text: windowText, hit: false }];

    const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
    const parts: SnippetPart[] = [];
    let last = 0;
    for (const match of windowText.matchAll(pattern)) {
        const at = match.index ?? 0;
        if (at > last) parts.push({ text: windowText.slice(last, at), hit: false });
        parts.push({ text: match[0], hit: true });
        last = at + match[0].length;
    }
    if (last < windowText.length) parts.push({ text: windowText.slice(last), hit: false });
    return parts.length > 0 ? parts : [{ text: windowText, hit: false }];
}

export function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toHit(doc: SearchDoc, score: number, query: string): SearchHit {
    return { doc, score, snippet: makeSnippet(doc.content, query) };
}

function matchesPart(doc: SearchDoc, partId?: number | null): boolean {
    return partId == null || doc.part_id === partId;
}

function substringSearch(query: string, docs: SearchDoc[], partId: number | null | undefined, limit: number): SearchHit[] {
    const terms = uniqueTerms(query);
    if (terms.length === 0) return [];
    const out: SearchHit[] = [];
    const perSection = new Map<string, number>();
    for (const doc of docs) {
        if (!matchesPart(doc, partId)) continue;
        const haystack = `${doc.section_title} ${doc.paper_title} ${doc.content}`.toLowerCase();
        if (!terms.every((term) => haystack.includes(term))) continue;

        // Do not flood one section while the ranked index is still building.
        const sectionKey = `${doc.part_id}-${doc.paper_id}-${doc.section_number}`;
        const seen = perSection.get(sectionKey) ?? 0;
        if (seen >= 3) continue;
        perSection.set(sectionKey, seen + 1);

        const first = Math.min(...terms.map((term) => {
            const pos = haystack.indexOf(term);
            return pos < 0 ? Number.MAX_SAFE_INTEGER : pos;
        }));
        out.push(toHit(doc, 1 / (1 + first), query));
        if (out.length >= limit) break;
    }
    return out;
}

function lunrSearch(query: string, partId: number | null | undefined, limit: number): SearchHit[] {
    if (!index) return [];
    const cleaned = query.replace(/[:~^*+-]/g, ' ').trim();
    if (!cleaned) return [];
    const words = cleaned.split(/\s+/);
    const last = words.pop() ?? '';
    const lunrQuery = [...words, last.length >= 2 ? `${last}*` : last].join(' ');

    let raw: Array<{ ref: string; score: number }> = [];
    try {
        raw = index.search(lunrQuery);
    } catch {
        try {
            raw = index.search(cleaned);
        } catch {
            return [];
        }
    }

    // Over-fetch when filtering by part so the filter does not empty the list.
    const fetchLimit = partId == null ? limit : limit * 4;
    const out: SearchHit[] = [];
    const seenSections = new Set<string>();
    for (const result of raw) {
        const doc = docMap.get(result.ref);
        if (!doc || !matchesPart(doc, partId)) continue;
        // Keep several paragraphs per section, but do not flood one section.
        const sectionKey = `${doc.part_id}-${doc.paper_id}-${doc.section_number}`;
        const count = (seenSections as Set<string>).has(sectionKey)
            ? out.filter((hit) => `${hit.doc.part_id}-${hit.doc.paper_id}-${hit.doc.section_number}` === sectionKey).length
            : 0;
        if (count >= 3) continue;
        seenSections.add(sectionKey);
        out.push(toHit(doc, result.score, query));
        if (out.length >= fetchLimit) break;
    }
    return out.slice(0, limit);
}

function titleSearch(query: string, docs: SearchDoc[], partId: number | null | undefined, limit: number): SearchHit[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const terms = uniqueTerms(q);

    const scored: Array<{ hit: SearchHit; rank: number }> = [];
    const seen = new Set<string>();

    for (const doc of docs) {
        if (!matchesPart(doc, partId)) continue;
        const sectionKey = `${doc.part_id}-${doc.paper_id}-${doc.section_number}`;
        if (seen.has(sectionKey)) continue;

        const title = `${doc.section_title} ${doc.paper_title}`.toLowerCase();
        if (!terms.every((term) => title.includes(term))) continue;

        let rank = 0.2;
        if (doc.section_title.toLowerCase().startsWith(q)) rank = 1;
        else if (doc.section_title.toLowerCase().includes(q)) rank = 0.8;
        else if (title.includes(q)) rank = 0.5;

        seen.add(sectionKey);
        scored.push({
            hit: { doc, score: rank, snippet: makeSnippet(`${doc.section_title}`, query, 60) },
            rank,
        });
    }

    scored.sort((a, b) => b.rank - a.rank || a.hit.doc.paper_id - b.hit.doc.paper_id);
    return scored.slice(0, limit).map((entry) => entry.hit);
}

export interface RunSearchOptions {
    mode: SearchMode;
    partId?: number | null;
    limit?: number;
}

/**
 * Run a search. In text mode this is synchronous once the docs are loaded;
 * while the Lunr index is still building, substring results are returned.
 */
export async function runSearch(query: string, options: RunSearchOptions): Promise<SearchHit[]> {
    const q = query.trim();
    if (!q) return [];
    const limit = options.limit ?? MAX_RESULTS;
    const cacheKey = `${options.mode}|${options.partId ?? 'all'}|${limit}|${q.toLowerCase()}`;
    if (resultCache.has(cacheKey)) return resultCache.get(cacheKey)!;

    const docs = await ensureDocs();
    const results = options.mode === 'titles'
        ? titleSearch(q, docs, options.partId, limit)
        : index
            ? lunrSearch(q, options.partId, limit)
            : substringSearch(q, docs, options.partId, limit);

    if (resultCache.size > 40) resultCache.clear();
    resultCache.set(cacheKey, results);
    return results;
}

/** Clear caches when the index finishes so queries re-run against Lunr. */
export function invalidateSearchCache(): void {
    resultCache.clear();
}
