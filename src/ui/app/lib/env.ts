/**
 * Runtime environment helpers.
 *
 * The same UI runs inside the Tauri webview (desktop and mobile) and in a
 * plain browser for development. Everything that needs a native API checks
 * `isTauri()` first and falls back to a web equivalent.
 */

export const isTauri = (): boolean =>
    typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** Apple platforms use the Command key, everyone else Control. */
export const isMacPlatform = (): boolean =>
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export const prefersDark = (): boolean =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;

export const prefersReducedMotion = (): boolean =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
