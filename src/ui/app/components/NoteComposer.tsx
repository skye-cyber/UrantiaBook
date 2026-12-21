import { useEffect, useRef, useState } from 'react';
import type { SectionRef } from '../types';
import { useApp } from '../state/AppContext';
import { Button, DialogHeader, Modal } from './ui';

export interface NoteQuote {
    text: string;
    paragraph: string;
    ref: SectionRef;
}

export function NoteComposer({
    quote,
    onClose,
}: {
    quote: NoteQuote | null;
    onClose: () => void;
}) {
    const { addNote } = useApp();
    const [comment, setComment] = useState('');
    const [saving, setSaving] = useState(false);
    const areaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        if (!quote) return;
        setComment('');
        const timer = window.setTimeout(() => areaRef.current?.focus(), 60);
        return () => window.clearTimeout(timer);
    }, [quote]);

    const save = async () => {
        if (!quote || !comment.trim() || saving) return;
        setSaving(true);
        await addNote({
            timestamp: new Date().toISOString(),
            comment: comment.trim(),
            text: quote.text,
            content: quote.text,
            ref: quote.ref,
            paragraph: quote.paragraph,
        });
        setSaving(false);
        onClose();
    };

    return (
        <Modal open={Boolean(quote)} onClose={onClose} labelledBy="note-composer-title" variant="sheet" className="sm:max-w-lg">
            <DialogHeader
                id="note-composer-title"
                title="Add a note"
                subtitle="Saved to your notes library"
                icon="note"
                onClose={onClose}
            />
            {quote && (
                <div className="overflow-y-auto px-5 pb-6 sm:px-6">
                    <blockquote className="mt-4 max-h-40 overflow-y-auto rounded-ub-md border-l-2 border-ub-accent bg-ub-surface-sunken px-3.5 py-3 font-ub-read text-[13.5px] leading-relaxed text-ub-text-soft">
                        {quote.text}
                    </blockquote>
                    <p className="mt-1.5 font-ub-mono text-[10.5px] text-ub-muted">{quote.paragraph}</p>

                    <label htmlFor="note-comment" className="mt-4 mb-1.5 block text-sm font-medium text-ub-text">
                        Your note
                    </label>
                    <textarea
                        id="note-comment"
                        ref={areaRef}
                        value={comment}
                        onChange={(event) => setComment(event.target.value)}
                        onKeyDown={(event) => {
                            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                                event.preventDefault();
                                void save();
                            }
                        }}
                        rows={4}
                        placeholder="What do you want to remember about this passage?"
                        className="w-full resize-none rounded-ub-md border border-ub-border bg-ub-surface-raised px-3 py-2.5 text-base text-ub-text placeholder:text-ub-muted focus:border-ub-primary focus:outline-none focus:ring-2 focus:ring-ub-primary/30 sm:text-sm"
                    />

                    <div className="mt-4 flex items-center justify-between">
                        <span className="text-[10.5px] text-ub-muted">Ctrl+Enter to save</span>
                        <div className="flex gap-2">
                            <Button variant="ghost" onClick={onClose}>
                                Cancel
                            </Button>
                            <Button variant="primary" onClick={() => void save()} disabled={!comment.trim() || saving}>
                                Save note
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </Modal>
    );
}
