/**
 * Small React hooks shared by the new UI.
 */

import { useEffect, useState } from 'react';

/** Subscribe to a CSS media query. */
export function useMediaQuery(query: string): boolean {
    const [matches, setMatches] = useState<boolean>(() =>
        typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
    );

    useEffect(() => {
        const media = window.matchMedia(query);
        const onChange = () => setMatches(media.matches);
        onChange();
        media.addEventListener('change', onChange);
        return () => media.removeEventListener('change', onChange);
    }, [query]);

    return matches;
}

/**
 * Keep `--app-height` in sync with the *visible* viewport.
 *
 * On mobile the on-screen keyboard shrinks the visual viewport without
 * resizing the layout viewport on every platform. Writing the height to a
 * CSS variable lets the shell, sheets and search input stay above the
 * keyboard instead of being covered by it.
 */
export function useAppHeight(): void {
    useEffect(() => {
        const root = document.documentElement;
        const update = () => {
            const viewport = window.visualViewport;
            const height = viewport ? viewport.height : window.innerHeight;
            root.style.setProperty('--app-height', `${Math.round(height)}px`);
        };
        update();
        window.visualViewport?.addEventListener('resize', update);
        window.visualViewport?.addEventListener('scroll', update);
        window.addEventListener('orientationchange', update);
        window.addEventListener('resize', update);
        return () => {
            window.visualViewport?.removeEventListener('resize', update);
            window.visualViewport?.removeEventListener('scroll', update);
            window.removeEventListener('orientationchange', update);
            window.removeEventListener('resize', update);
            root.style.removeProperty('--app-height');
        };
    }, []);
}

/** Debounce a rapidly changing value (search input, scroll position...). */
export function useDebouncedValue<T>(value: T, delay = 200): T {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const timer = window.setTimeout(() => setDebounced(value), delay);
        return () => window.clearTimeout(timer);
    }, [value, delay]);
    return debounced;
}
