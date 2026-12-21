/**
 * Saved library: bookmarks, favourites, notes and highlights in one place,
 * with filtering, jump-to-reference and deletion.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { CollectionItem, Highlight, NoteRecord, SavedTab, SectionRef } from '../types';
import { useApp } from '../state/AppContext';
import { partIdForPaper } from '../lib/book';
import { toRef } from '../lib/collections';
import { Button, DialogHeader, EmptyState, Icon, IconButton, Modal, type IconName } from './ui';

const TABS: Array<{ id: SavedTab; label: string; icon: IconName }> = [
    { id: 'bookmarks', label: 'Bookmarks', icon: 'bookmark' },
    { id: 'favourites', label: 'Favourites', icon: 'heart' },
    { id: 'notes', label: 'Notes', icon: 'note' },
    { id: 'highlights', label: 'Highlights', icon: 'highlight' },
];

function plainText(value?: string): string {
    return (value ?? '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
}

function formatDate(value?: string | number): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function noteRef(note: NoteRecord): { ref: SectionRef; paragraph?: string } | null {
    if (note.ref) {
        return { ref: note.ref, paragraph: note.paragraph };
    }
    const source = `${plainText(note.content)} ${plainText(note.text)}`;
    const match = source.match(/(\d+):(\d+)\.(\d+)/);
    if (!match) return null;
    const paperId = Number(match[1]);
    const sectionNumber = Number(match[2]);
    return {
        ref: { partId: partIdForPaper(paperId), paperId, sectionNumber },
        paragraph: match[0],
    };
}

function ItemRow({
    title,
    path,
    snippet,
    meta,
    accent,
    onOpen,
    onEdit,
    editLabel,
    onDelete,
    deleteLabel,
}: {
    title: string;
    path: string;
    snippet?: string;
    meta?: string;
    accent?: string;
    onOpen?: () => void;
    onEdit?: () => void;
    editLabel?: string;
    onDelete: () => void;
    deleteLabel: string;
}) {
    return (
        <li className="flex items-stretch border-b border-ub-border/70 last:border-b-0">
            <button
                onClick={onOpen}
                disabled={!onOpen}
                className="flex min-w-0 flex-1 items-start gap-3 px-3.5 py-3 text-left transition-colors enabled:hover:bg-ub-surface-sunken disabled:cursor-default"
            >
                {accent && (
                    <span
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: accent }}
                        aria-hidden="true"
                    />
                )}
                <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ub-text">
                            {title}
                        </span>
                        {meta && (
                            <span className="shrink-0 font-ub-mono text-[9.5px] text-ub-muted">{meta}</span>
                        )}
                    </span>
                    <span className="mt-0.5 block truncate text-[10.5px] text-ub-muted">{path}</span>
                    {snippet && (
                        <span className="mt-1 line-clamp-2 block font-ub-read text-[11.5px] leading-relaxed text-ub-text-soft">
                            {snippet}
                        </span>
                    )}
                </span>
            </button>
            <div className="flex shrink-0 items-center pr-1.5">
                {onEdit && (
                    <IconButton
                        label={editLabel ?? 'Edit'}
                        icon="edit"
                        size={15}
                        onClick={onEdit}
                    />
                )}
                <IconButton
                    label={deleteLabel}
                    icon="trash"
                    size={15}
                    onClick={onDelete}
                    className="hover:text-ub-danger"
                />
            </div>
        </li>
    );
}

export function Saved() {
    const {
        savedTab,
        setSavedTab,
        bookmarks,
        favourites,
        notes,
        highlights,
        openSection,
        toggleBookmark,
        toggleFavourite,
        updateNote,
        deleteNote,
        removeHighlight,
        confirm,
        navigate,
        progress,
    } = useApp();
    const [filter, setFilter] = useState('');
    const [editingNote, setEditingNote] = useState<NoteRecord | null>(null);
    const [editComment, setEditComment] = useState('');
    const editAreaRef = useRef<HTMLTextAreaElement>(null);

    // The modal's focus trap focuses its first control; put the cursor in the
    // textarea instead once the editor is open.
    useEffect(() => {
        if (!editingNote) return;
        const timer = window.setTimeout(() => {
            const area = editAreaRef.current;
            area?.focus();
            area?.setSelectionRange(area.value.length, area.value.length);
        }, 60);
        return () => window.clearTimeout(timer);
    }, [editingNote]);

    const query = filter.trim().toLowerCase();
    const matches = (...values: Array<string | undefined>) =>
        !query || values.some((value) => (value ?? '').toLowerCase().includes(query));

    const bookmarkItems = useMemo(
        () =>
            bookmarks
                .filter((item) => matches(item.section_title, item.part_name, `paper ${item.paper_id}`))
                .sort((a, b) => (b.addedAt ?? '').localeCompare(a.addedAt ?? '')),
        [bookmarks, query],
    );
    const favouriteItems = useMemo(
        () =>
            favourites
                .filter((item) => matches(item.section_title, item.part_name, `paper ${item.paper_id}`))
                .sort((a, b) => (b.addedAt ?? '').localeCompare(a.addedAt ?? '')),
        [favourites, query],
    );
    const noteItems = useMemo(
        () => notes.filter((note) => matches(note.comment, note.text, note.content)),
        [notes, query],
    );
    const highlightItems = useMemo(
        () => [...highlights].filter((item) => matches(item.text)).sort((a, b) => b.createdAt - a.createdAt),
        [highlights, query],
    );

    const counts: Record<SavedTab, number> = {
        bookmarks: bookmarks.length,
        favourites: favourites.length,
        notes: notes.length,
        highlights: highlights.length,
    };

    const openCollectionItem = (item: CollectionItem) => {
        void openSection(toRef(item));
    };

    const removeBookmark = async (item: CollectionItem) => {
        await toggleBookmark(toRef(item));
    };

    const removeFavourite = async (item: CollectionItem) => {
        await toggleFavourite(toRef(item));
    };

    const removeNote = async (note: NoteRecord) => {
        const ok = await confirm({
            title: 'Delete this note?',
            message: 'The note will be removed from this device. This cannot be undone.',
            confirmLabel: 'Delete note',
            danger: true,
        });
        if (ok) await deleteNote(note.timestamp);
    };

    const openHighlight = (highlight: Highlight) => {
        void openSection(highlight.ref, { paragraph: highlight.paragraph });
    };

    const removeSavedHighlight = async (highlight: Highlight) => {
        const ok = await confirm({
            title: 'Remove this highlight?',
            message: 'The highlighted text will return to normal.',
            confirmLabel: 'Remove',
            danger: true,
        });
        if (ok) await removeHighlight(highlight.id);
    };

    const isFiltering = query.length > 0;

    // Shared empty-state action: return to the reader at the last place, or
    // browse the book when nothing has been read yet.
    const emptyAction = (
        <Button
            variant="secondary"
            size="sm"
            onClick={() => {
                if (progress) void openSection(progress.ref, { restoreScroll: true });
                else navigate({ name: 'home' });
            }}
        >
            {progress ? 'Continue reading' : 'Browse the book'}
        </Button>
    );

    return (
        <div className="h-full overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-2xl px-5 pt-7 pb-16 sm:px-8 sm:pt-9">
                <h1 className="font-ub-display text-2xl font-semibold tracking-tight text-ub-text sm:text-[28px]">
                    Saved
                </h1>
                <p className="mt-1 text-[12px] text-ub-muted">
                    Bookmarks, favourites, notes and highlights, kept on this device.
                </p>

                <div className="mt-4 flex items-center gap-2">
                    <div className="relative min-w-0 flex-1">
                        <Icon
                            name="search"
                            size={14}
                            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ub-muted"
                        />
                        <input
                            value={filter}
                            onChange={(event) => setFilter(event.target.value)}
                            placeholder="Filter saved items"
                            aria-label="Filter saved items"
                            className="h-11 w-full rounded-ub-md border border-ub-border bg-ub-surface-raised pr-2 pl-8 text-[16px] text-ub-text placeholder:text-ub-muted focus:border-ub-primary focus:outline-none sm:h-9 sm:text-[12.5px]"
                        />
                    </div>
                </div>

                <div
                    role="group"
                    aria-label="Saved item type"
                    className="mt-3 grid grid-cols-2 gap-1.5 pb-1 sm:flex sm:flex-wrap"
                >
                    {TABS.map((tab) => {
                        const active = savedTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                aria-pressed={active}
                                onClick={() => setSavedTab(tab.id)}
                                className={`flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors sm:min-h-9 ${
                                    active
                                        ? 'border-ub-primary bg-ub-primary-soft text-ub-primary'
                                        : 'border-ub-border bg-ub-surface-raised text-ub-text-soft hover:border-ub-border-strong hover:text-ub-text'
                                }`}
                            >
                                <Icon name={tab.icon} size={13} />
                                {tab.label}
                                <span className="font-ub-mono text-[10px] opacity-70">{counts[tab.id]}</span>
                            </button>
                        );
                    })}
                </div>

                <div className="mt-3 overflow-hidden rounded-ub-md border border-ub-border bg-ub-surface-raised">
                    {savedTab === 'bookmarks' || savedTab === 'favourites' ? (
                        (savedTab === 'bookmarks' ? bookmarkItems : favouriteItems).length > 0 ? (
                            <ul>
                                {(savedTab === 'bookmarks' ? bookmarkItems : favouriteItems).map((item) => (
                                    <ItemRow
                                        key={`${item.part_id}-${item.paper_id}-${item.section_number}`}
                                        title={item.section_title ?? `Paper ${item.paper_id}, section ${item.section_number}`}
                                        path={[item.part_name ?? `Part ${item.part_id}`, `Paper ${item.paper_id}`].join(' · ')}
                                        meta={formatDate(item.addedAt)}
                                        onOpen={() => openCollectionItem(item)}
                                        onDelete={() =>
                                            void (savedTab === 'bookmarks'
                                                ? removeBookmark(item)
                                                : removeFavourite(item))
                                        }
                                        deleteLabel={savedTab === 'bookmarks' ? 'Remove bookmark' : 'Remove favourite'}
                                    />
                                ))}
                            </ul>
                        ) : (
                            <EmptyState
                                icon={savedTab === 'bookmarks' ? 'bookmark' : 'heart'}
                                title={isFiltering ? 'No matches' : `No ${savedTab} yet`}
                                body={
                                    isFiltering
                                        ? 'Try a different filter.'
                                        : `Use the ${savedTab === 'bookmarks' ? 'bookmark' : 'heart'} button while reading to save a section here.`
                                }
                                action={!isFiltering ? emptyAction : undefined}
                            />
                        )
                    ) : savedTab === 'notes' ? (
                        noteItems.length > 0 ? (
                            <ul>
                                {noteItems.map((note) => {
                                    const ref = noteRef(note);
                                    return (
                                        <ItemRow
                                            key={note.timestamp}
                                            title={note.comment?.trim() || 'Note'}
                                            path={
                                                ref
                                                    ? `Paper ${ref.ref.paperId} · Section ${ref.ref.sectionNumber}`
                                                    : 'Note without a reference'
                                            }
                                            snippet={plainText(note.text || note.content)}
                                            meta={formatDate(note.timestamp)}
                                            onOpen={ref ? () => void openSection(ref.ref, { paragraph: ref.paragraph }) : undefined}
                                            onEdit={() => {
                                                setEditingNote(note);
                                                setEditComment(note.comment ?? '');
                                            }}
                                            editLabel="Edit note"
                                            onDelete={() => void removeNote(note)}
                                            deleteLabel="Delete note"
                                        />
                                    );
                                })}
                            </ul>
                        ) : (
                            <EmptyState
                                icon="note"
                                title={isFiltering ? 'No matches' : 'No notes yet'}
                                body={
                                    isFiltering
                                        ? 'Try a different filter.'
                                        : 'Select text while reading and choose Note to keep your thoughts here.'
                                }
                                action={!isFiltering ? emptyAction : undefined}
                            />
                        )
                    ) : highlightItems.length > 0 ? (
                        <ul>
                            {highlightItems.map((highlight) => (
                                <ItemRow
                                    key={highlight.id}
                                    title={highlight.text}
                                    path={`Paper ${highlight.ref.paperId} · Section ${highlight.ref.sectionNumber}`}
                                    meta={formatDate(highlight.createdAt)}
                                    accent={
                                        highlight.color === 'amber'
                                            ? '#F2C94C'
                                            : highlight.color === 'sage'
                                                ? '#9CCB9C'
                                                : highlight.color === 'sky'
                                                    ? '#9CC4E4'
                                                    : '#E8A3A3'
                                    }
                                    onOpen={() => openHighlight(highlight)}
                                    onDelete={() => void removeSavedHighlight(highlight)}
                                    deleteLabel="Remove highlight"
                                />
                            ))}
                        </ul>
                    ) : (
                        <EmptyState
                            icon="highlight"
                            title={isFiltering ? 'No matches' : 'No highlights yet'}
                            body={
                                isFiltering
                                    ? 'Try a different filter.'
                                    : 'Select a passage while reading and pick a colour to highlight it.'
                            }
                            action={!isFiltering ? emptyAction : undefined}
                        />
                    )}
                </div>
            </div>

            <Modal
                open={Boolean(editingNote)}
                onClose={() => setEditingNote(null)}
                labelledBy="note-edit-title"
                variant="sheet"
                className="sm:max-w-lg"
            >
                <DialogHeader
                    id="note-edit-title"
                    title="Edit note"
                    subtitle="The saved passage stays attached"
                    icon="edit"
                    onClose={() => setEditingNote(null)}
                />
                {editingNote && (
                    <div className="px-5 pb-6 sm:px-6">
                        <blockquote className="mt-4 max-h-32 overflow-y-auto rounded-ub-md border-l-2 border-ub-accent bg-ub-surface-sunken px-3.5 py-3 font-ub-read text-[13px] leading-relaxed text-ub-text-soft">
                            {plainText(editingNote.text || editingNote.content) || 'Saved passage'}
                        </blockquote>
                        <label
                            htmlFor="note-edit-comment"
                            className="mt-4 mb-1.5 block text-sm font-medium text-ub-text"
                        >
                            Your note
                        </label>
                        <textarea
                            id="note-edit-comment"
                            ref={editAreaRef}
                            value={editComment}
                            rows={4}
                            onChange={(event) => setEditComment(event.target.value)}
                            onKeyDown={(event) => {
                                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                                    event.preventDefault();
                                    if (editComment.trim()) {
                                        void updateNote(editingNote.timestamp, {
                                            comment: editComment.trim(),
                                        }).then(() => setEditingNote(null));
                                    }
                                }
                            }}
                            className="w-full resize-none rounded-ub-md border border-ub-border bg-ub-surface-raised px-3 py-2.5 text-base text-ub-text focus:border-ub-primary focus:outline-none focus:ring-2 focus:ring-ub-primary/30 sm:text-sm"
                        />
                        <div className="mt-4 flex justify-end gap-2">
                            <Button variant="ghost" onClick={() => setEditingNote(null)}>
                                Cancel
                            </Button>
                            <Button
                                variant="primary"
                                disabled={!editComment.trim()}
                                onClick={() => {
                                    void updateNote(editingNote.timestamp, {
                                        comment: editComment.trim(),
                                    }).then(() => setEditingNote(null));
                                }}
                            >
                                Save changes
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}
