/**
 * Read-aloud player.
 *
 * Long sections are split into chunks no larger than the TTS engine's
 * configured limit, generated and played one after another. Rendered only in
 * the Tauri app (the browser preview has no native TTS).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Section } from '../types';
import { globalEventBus } from '../../../Globals/eventBus';
import { ubook } from '../../../common/ubook';
import { useApp } from '../state/AppContext';
import { Icon, Spinner } from './ui';

type Status = 'idle' | 'loading' | 'playing' | 'paused';

/** Split text into chunks under `maxLength`, preferring sentence breaks. */
export function splitIntoChunks(text: string, maxLength: number): string[] {
    const chunks: string[] = [];
    const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text];
    let current = '';

    const flush = () => {
        if (current.trim()) chunks.push(current.trim());
        current = '';
    };

    for (const sentence of sentences) {
        if (`${current} ${sentence}`.trim().length <= maxLength) {
            current = `${current} ${sentence}`.trim();
            continue;
        }
        flush();
        if (sentence.length <= maxLength) {
            current = sentence;
            continue;
        }
        // A single sentence longer than the limit: split on word boundaries.
        let buffer = '';
        for (const word of sentence.split(/\s+/)) {
            if (`${buffer} ${word}`.trim().length > maxLength) {
                if (buffer) chunks.push(buffer);
                buffer = word;
            } else {
                buffer = `${buffer} ${word}`.trim();
            }
        }
        current = buffer;
    }
    flush();
    return chunks;
}

export function ReadAloudBar({ section, paperTitle }: { section: Section; paperTitle: string }) {
    const { toast, settings } = useApp();
    const [status, setStatus] = useState<Status>('idle');
    const [index, setIndex] = useState(0);
    const [total, setTotal] = useState(0);

    const statusRef = useRef<Status>('idle');
    const indexRef = useRef(0);
    const chunksRef = useRef<string[]>([]);
    const tokenRef = useRef(0);

    useEffect(() => {
        statusRef.current = status;
    }, [status]);

    const playChunk = useCallback(
        async (chunkIndex: number) => {
            const chunks = chunksRef.current;
            if (chunkIndex >= chunks.length) {
                setStatus('idle');
                setIndex(0);
                indexRef.current = 0;
                return;
            }
            const token = ++tokenRef.current;
            indexRef.current = chunkIndex;
            setIndex(chunkIndex);
            setStatus('loading');
            ubook.player.setPlaybackRate(settings.audio.speed);

            const audio = await ubook.tts.generate(chunks[chunkIndex]);
            if (token !== tokenRef.current) return;
            if (!audio || audio.includes('[ERR]')) {
                setStatus('idle');
                toast('Read aloud is not configured on this device', 'error');
                return;
            }
            const ok = await ubook.player.play(audio);
            if (token !== tokenRef.current) return;
            if (!ok) {
                setStatus('idle');
                toast('Could not play the audio', 'error');
                return;
            }
            setStatus('playing');
        },
        [toast, settings.audio.speed],
    );

    const start = useCallback(async () => {
        const text = `${paperTitle}. ${section.title}. ${section.paragraphs.map((p) => p.text).join('\n\n')}`;
        let maxLength = 1000;
        try {
            const config = await ubook.config.read();
            maxLength = Number(config?.tts?.maxTextLength) || 1000;
        } catch {
            // Use the safe default.
        }
        chunksRef.current = splitIntoChunks(text, Math.max(200, maxLength));
        setTotal(chunksRef.current.length);
        indexRef.current = 0;
        void playChunk(0);
    }, [paperTitle, section, playChunk]);

    const pause = () => {
        ubook.player.pause();
        setStatus('paused');
    };

    const resume = () => {
        const result = ubook.player.resume();
        if (result === 'resumed') setStatus('playing');
        else void playChunk(indexRef.current);
    };

    const stop = useCallback(() => {
        tokenRef.current += 1;
        ubook.player.stop();
        chunksRef.current = [];
        indexRef.current = 0;
        setStatus('idle');
        setIndex(0);
        setTotal(0);
    }, []);

    // Advance to the next chunk when one finishes.
    useEffect(() => {
        const onEnd = () => {
            if (statusRef.current === 'idle') return;
            const next = indexRef.current + 1;
            if (next < chunksRef.current.length) {
                void playChunk(next);
            } else {
                setStatus('idle');
                indexRef.current = 0;
                setIndex(0);
            }
        };
        globalEventBus.on('player:stream:end', onEnd);
        return () => {
            globalEventBus.off('player:stream:end', onEnd);
        };
    }, [playChunk]);

    // Switching sections stops playback.
    const sectionKey = `${section.section_number}-${section.title}`;
    useEffect(() => {
        return () => {
            tokenRef.current += 1;
            ubook.player.stop();
        };
    }, [sectionKey]);

    const toggle = () => {
        if (status === 'idle') void start();
        else if (status === 'paused') resume();
        else if (status === 'playing') pause();
    };

    return (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-3 pb-3">
            <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-ub-border bg-ub-surface-raised/95 py-1 pr-1 pl-1.5 shadow-ub-md backdrop-blur">
                <button
                    onClick={toggle}
                    aria-label={status === 'playing' ? 'Pause reading' : status === 'paused' ? 'Resume reading' : 'Listen to this section'}
                    title={status === 'playing' ? 'Pause' : 'Listen'}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-ub-primary text-white transition-opacity hover:opacity-90 dark:text-[#10131c]"
                >
                    {status === 'loading' ? (
                        <Spinner size={13} />
                    ) : (
                        <Icon name={status === 'playing' ? 'pause' : 'play'} size={14} />
                    )}
                </button>

                {status === 'idle' ? (
                    <button
                        onClick={() => void start()}
                        className="pr-2.5 pl-1 text-[11.5px] font-medium text-ub-text-soft hover:text-ub-text"
                    >
                        Listen to this section
                    </button>
                ) : (
                    <>
                        <span className="px-2 font-ub-mono text-[10px] text-ub-muted" aria-live="polite">
                            {index + 1}/{total}
                        </span>
                        <button
                            onClick={stop}
                            aria-label="Stop reading aloud"
                            title="Stop"
                            className="flex h-8 w-8 items-center justify-center rounded-full text-ub-muted hover:bg-ub-surface-sunken hover:text-ub-text"
                        >
                            <Icon name="stop" size={13} />
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
