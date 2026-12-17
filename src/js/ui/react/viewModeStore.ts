export type ViewMode = '2d' | '3d';

interface ViewModeState {
    mode: ViewMode;
    loading: boolean;
    failed: boolean;
}

let state: ViewModeState = { mode: '2d', loading: false, failed: false };
let switchView: ((mode: ViewMode) => Promise<void>) | null = null;
const listeners = new Set<() => void>();

function publish(nextState: ViewModeState): void {
    state = nextState;
    listeners.forEach(listener => listener());
}

export function getViewMode(): ViewModeState {
    return state;
}

export function subscribeViewMode(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** The map says which view is on screen */
export function reportViewMode(mode: ViewMode): void {
    publish({ mode, loading: false, failed: false });
}

export function registerViewSwitch(handler: (mode: ViewMode) => Promise<void>): void {
    switchView = handler;
}

export async function requestViewMode(mode: ViewMode): Promise<void> {
    if (!switchView || state.loading || state.mode === mode) return;
    publish({ ...state, loading: true, failed: false });
    try {
        await switchView(mode);
        reportViewMode(mode);
    } catch (error) {
        console.error('Unable to change the map view', error);
        publish({ ...state, loading: false, failed: true });
    }
}
