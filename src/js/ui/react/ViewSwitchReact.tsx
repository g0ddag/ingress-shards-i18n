import React, { useSyncExternalStore } from "react";
import { t } from "../../i18n/index.js";
import { GlassTabs } from "./liquid-glass/glass-tabs.js";
import { getViewMode, requestViewMode, subscribeViewMode } from "./viewModeStore.js";

export function ViewSwitchReact(): React.JSX.Element {
    const { mode, loading, failed } = useSyncExternalStore(subscribeViewMode, getViewMode);
    const title = failed ? t('map.view_3d_error') : t(mode === '2d' ? 'map.view_3d' : 'map.view_2d');

    return (
        <div className="map-view-switch" title={title} aria-busy={loading}>
            <GlassTabs
                aria-label={t('map.view_3d')}
                className="map-ground"
                value={loading ? (mode === '2d' ? '3d' : '2d') : mode}
                onValueChange={next => void requestViewMode(next)}
                options={[{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }]}
            />
        </div>
    );
}
