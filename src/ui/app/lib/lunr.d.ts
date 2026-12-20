// Minimal ambient declarations for the parts of Lunr used by the app.
// Lunr does not ship its own TypeScript types and only a small surface is
// consumed here.
declare module 'lunr' {
    export interface BuilderLike {
        pipeline: { add(...fns: unknown[]): void };
        searchPipeline: { add(...fns: unknown[]): void };
        ref(name: string): void;
        field(name: string, attrs?: Record<string, unknown>): void;
        add(doc: Record<string, unknown>): void;
        build(): unknown;
    }

    interface Lunr {
        (config: (this: BuilderLike) => void): unknown;
        Builder: new () => BuilderLike;
        trimmer: unknown;
        stopWordFilter: unknown;
        stemmer: unknown;
    }

    const lunr: Lunr;
    export default lunr;
}
