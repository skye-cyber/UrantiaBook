/**
 * Text-to-speech helpers.
 */

/**
 * Split text into chunks under `maxLength`, preferring sentence breaks.
 * The native TTS engine truncates input at its configured limit, so a long
 * section is generated and played as a queue of chunks instead.
 */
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
