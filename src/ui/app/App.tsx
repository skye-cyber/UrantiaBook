/**
 * Redesigned Urantia Book app.
 *
 * One provider, one shell, four screens. The legacy UI tree under
 * `src/ui/components` and `src/ui/Pages` is no longer imported.
 */

import { Component, type ReactNode } from 'react';
import { AppProvider, useApp } from './state/AppContext';
import { Shell } from './components/Shell';
import { Home } from './components/Home';
import { Reader } from './components/Reader';
import { Saved } from './components/Saved';
import { Settings } from './components/Settings';
import { Button } from './components/ui';
import '../../styles/index.css';

/** Keeps a rendering error from blanking the whole app. */
class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
    state: { error: Error | null } = { error: null };

    static getDerivedStateFromError(error: Error) {
        return { error };
    }

    componentDidCatch(error: Error, info: unknown) {
        console.error('UI error boundary caught an error', error, info);
    }

    render() {
        if (this.state.error) {
            return (
                <div className="flex h-full items-center justify-center bg-ub-bg p-6 text-ub-text">
                    <div className="max-w-md text-center">
                        <h1 className="font-ub-display text-xl font-semibold">Something went wrong.</h1>
                        <p className="mt-2 text-sm text-ub-text-soft">
                            The reader hit an unexpected error. Your place and saved items are safe
                            on this device.
                        </p>
                        <details className="mt-3 text-left text-xs text-ub-muted">
                            <summary className="cursor-pointer">Technical details</summary>
                            <pre className="mt-2 overflow-x-auto rounded-ub-sm bg-ub-surface-sunken p-3 whitespace-pre-wrap">
                                {this.state.error.message}
                            </pre>
                        </details>
                        <Button variant="primary" className="mt-5" onClick={() => window.location.reload()}>
                            Reload the app
                        </Button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}

function Screen() {
    const { view } = useApp();
    switch (view.name) {
        case 'read':
            return <Reader />;
        case 'saved':
            return <Saved />;
        case 'settings':
            return <Settings />;
        case 'home':
        default:
            return <Home />;
    }
}

export default function App() {
    return (
        <AppProvider>
            <AppErrorBoundary>
                <Shell>
                    <Screen />
                </Shell>
            </AppErrorBoundary>
        </AppProvider>
    );
}
