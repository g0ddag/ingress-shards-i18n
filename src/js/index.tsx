import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";
import { setWorkerUrl } from "maplibre-gl";
import "../../gen/flag-icons.css";
import "../assets/liquid-glass.css";
import "../assets/main.css";
import { createRoot } from "react-dom/client";
import { initMap, restoreRequested3DView } from "./ui/map/map-manager.js";
import { initDataStore } from "./data/data-store.js";
import { initController } from "./ui/ui-controller.js";
import { initI18n } from "./i18n/index.js";
import { AppChrome } from "./ui/react/AppChrome.js";

// The worker is copied next to the bundle (see webpack.common.js). Resolve it
// against the document so it also works under the GitHub Pages project subpath.
setWorkerUrl(new URL('js/maplibre-gl-worker.mjs', document.baseURI).href);

const ROUTE_RESTORE_PARAM = 'ism-route';

function restoreRouteAfterLocaleChange(): void {
    const currentUrl = new URL(window.location.href);
    const pendingRoute = currentUrl.searchParams.get(ROUTE_RESTORE_PARAM);
    if (!pendingRoute?.startsWith('#/')) return;

    currentUrl.searchParams.delete(ROUTE_RESTORE_PARAM);
    currentUrl.hash = pendingRoute;
    history.replaceState(history.state, '', `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
}

async function initApplication(): Promise<void> {
    try {
        restoreRouteAfterLocaleChange();
        initI18n();

        const reactRoot = document.getElementById('react-ui-root');
        if (reactRoot) {
            createRoot(reactRoot).render(<AppChrome />);
        }

        const map = initMap();
        await initDataStore();
        initController(map);
        await restoreRequested3DView(map);
    } catch (error) {
        console.error("Failed to start application:", error);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initApplication();
});
