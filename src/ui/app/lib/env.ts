/**
 * Runtime environment helpers.
 *
 * The same UI runs inside the Tauri webview (desktop and mobile) and in a
 * plain browser for development. Everything that needs a native API checks
 * `isTauri()` first and falls back to a web equivalent.
 */

export const isTauri = (): boolean =>
    typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const isTouch = (): boolean =>
    typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

export const prefersDark = (): boolean =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;

export const prefersReducedMotion = (): boolean =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
