import * as L from "leaflet";
import {
    ArcType,
    Billboard,
    BillboardCollection,
    BoundingSphere,
    Cartesian2,
    Cartesian3,
    Cartographic,
    Color,
    ConstantProperty,
    CallbackPositionProperty,
    CallbackProperty,
    createWorldTerrainAsync,
    DistanceDisplayCondition,
    Ellipsoid,
    EllipsoidTerrainProvider,
    Entity,
    HeightReference,
    HeadingPitchRange,
    HorizontalOrigin,
    ImageMaterialProperty,
    Ion,
    Math as CesiumMath,
    Matrix4,
    NearFarScalar,
    Rectangle,
    sampleTerrainMostDetailed,
    ScreenSpaceEventHandler,
    ScreenSpaceEventType,
    UrlTemplateImageryProvider,
    VerticalOrigin,
    Viewer,
    type TerrainProvider,
} from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import { getColorMode, subscribeColorMode } from "../react/colorModeStore.js";
import {
    getAnimationControlState,
    reportAnimationPlayback,
    selectAnimationLink,
    subscribeAnimationControls,
} from "../react/animationControlStore.js";
import { reportViewMode } from "../react/viewModeStore.js";
import { t } from "../../i18n/index.js";
import { getAllSeriesIds, getSeriesMetadata } from "../../data/data-store.js";
import { navigate } from "../../router.js";
import { getSiteLayers } from "../site-renderer.js";
import {
    getLinkArcOffsetMeters,
    PORTAL_CONTROL_RADIUS_METERS,
    getSeriesGlobeCenter,
    getTerrainRingCoordinates,
    interpolateLongitude,
} from "./map-3d-geometry.js";
import shardIconUrl from "../../../images/abaddon1_shard.png";
import { set3DViewRequested } from "./map-view-state.js";
import { ShardMotionLayer, type ShardTrack } from "./shard-motion-layer.js";
import {
    resolveTerrainProvider,
    sampleRoutesTerrain,
    type GroundedTerrainRoutePoint,
    type TerrainRoutePoint,
} from "./map-3d-terrain.js";
import {
    SHARD_MODEL_GROUND_OFFSET_METERS,
    SHARD_MODEL_SCALE,
    SHARD_MODEL_URI,
} from "./map-3d-shard-model.js";

const PATH_SAMPLE_INTERVAL_METERS = 75;
const MIN_SAMPLES_PER_SEGMENT = 24;
const MAX_SAMPLES_PER_SEGMENT = 48;
const SHARD_ANIMATION_START_DELAY_MS = 1100;
const SHARD_LOGO_SIZE_PIXELS = 14;
const SHARD_LOGO_MIN_DISTANCE_METERS = 900;
// Beyond this the crystal is smaller on screen than the logo in front of it
const SHARD_MODEL_MAX_DISTANCE_METERS = 1500;
const HOVER_PICK_INTERVAL_MS = 80;
// Geometry and textures of a new view are built over several frames
const SETTLE_RENDER_MS = 4000;
const TARGET_SIZE_METERS = 32;
const TARGET_TERRAIN_OFFSET_METERS = 1.5;
const PORTAL_HIT_SIZE_PIXELS = 30;
const SERIES_GLOBE_CAMERA_HEIGHT_METERS = 12_000_000;

interface SelectablePolyline extends L.Polyline {
    _shardPathKey?: string;
}

interface MirrorMarker extends L.Marker {
    _siteId?: string;
    _map3dImageUrl?: string;
    _map3dAccentColor?: string;
    _map3dLabel?: string;
    _map3dNavigate?: boolean;
    _map3dBadge?: string;
    _map3dWinnerImageUrl?: string;
}

type RoutePoint = TerrainRoutePoint;

interface ShardAnimation {
    points: RoutePoint[];
    cumulative: number[];
    totalDistance: number;
    duration: number;
    linkKeys: string[];
}

interface GroundedShardAnimation extends Omit<ShardAnimation, "points"> {
    points: GroundedTerrainRoutePoint[];
}

interface MotionShard {
    animation: GroundedShardAnimation;
    logo: Billboard;
    position: Cartesian3;
}

type PopupSource = () => string | null;

function createImageryProvider(mode: "light" | "dark"): UrlTemplateImageryProvider {
    // CARTO's anonymous raster tiles now return an "API KEY REQUIRED"
    // placeholder, and Cesium cannot draw CARTO's vector styles. Esri's gray
    // canvas basemaps keep the same muted look and are served without a key.
    const variant = mode === "light" ? "World_Light_Gray_Base" : "World_Dark_Gray_Base";
    return new UrlTemplateImageryProvider({
        url: `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${variant}/MapServer/tile/{z}/{y}/{x}`,
        maximumLevel: 16,
        credit: "Tiles © Esri: Esri, HERE, Garmin, © OpenStreetMap contributors",
    });
}

class View3D {
    private readonly leafletMap: L.Map;
    private readonly container: HTMLDivElement;
    private readonly overviewTerrainProvider = new EllipsoidTerrainProvider();
    private siteTerrainProvider: TerrainProvider = this.overviewTerrainProvider;
    private readonly siteTerrainProviderReady: Promise<TerrainProvider>;
    private viewer: Viewer | null = null;
    private clickHandler: ScreenSpaceEventHandler | null = null;
    private controlHost: HTMLDivElement | null = null;
    private seasonToggle: HTMLButtonElement | null = null;
    private seasonMenu: HTMLDivElement | null = null;
    private readonly seasonButtons = new Map<string, HTMLButtonElement>();
    private waveControl: HTMLDivElement | null = null;
    private waveMenu: HTMLDivElement | null = null;
    private waveToggle: HTMLButtonElement | null = null;
    private currentWaveSiteKey = "";
    private popup: HTMLDivElement | null = null;
    private readonly popupByEntityId = new Map<string, PopupSource>();
    private readonly clickActionByEntityId = new Map<string, () => void>();
    private readonly linkKeyByEntityId = new Map<string, string>();
    private readonly linkEntities: Array<{ entity: Entity; linkKey: string; baseWidth: number }> = [];
    private motionShards: MotionShard[] = [];
    private motionShardLogos: BillboardCollection | null = null;
    // The crystals of the moving shards near the camera, made when first needed
    private readonly motionShardEntities = new Map<MotionShard, Entity>();
    private shardAnimationRunning = false;
    private hoverPosition: Cartesian2 | null = null;
    private hoverTimer: ReturnType<typeof setTimeout> | null = null;
    private cameraMoving = false;
    private settleUntil = 0;
    private shardAnimationTimer: ReturnType<typeof setTimeout> | null = null;
    private shardAnimationElapsed = 0;
    private shardAnimationLastTickAt = 0;
    private activeSelectedLinkKey: string | null = null;
    private animationCommandVersion = getAnimationControlState().commandVersion;
    private remirrorTimer: ReturnType<typeof setTimeout> | null = null;
    private mirrorGeneration = 0;
    private seriesOverviewActive = false;
    private active = false;
    private nextEntityId = 0;
    private readonly handleLeafletLayerChange = () => this.scheduleRemirror();
    private readonly handleLeafletMoveEnd = () => this.followLeafletCamera();

    constructor(leafletMap: L.Map) {
        this.leafletMap = leafletMap;
        this.container = document.createElement("div");
        this.container.id = "map3d";
        document.body.appendChild(this.container);
        this.siteTerrainProviderReady = resolveTerrainProvider<TerrainProvider>(__CESIUM_ION_TOKEN__, {
            configureToken: token => { Ion.defaultAccessToken = token; },
            createWorldTerrain: () => createWorldTerrainAsync({
                requestVertexNormals: true,
            }),
            createFallbackTerrain: () => this.overviewTerrainProvider,
            onError: error => console.warn("Unable to load Cesium World Terrain; using a flat globe", error),
        });
        void this.siteTerrainProviderReady.then(provider => {
            this.siteTerrainProvider = provider;
            if (!this.viewer || !this.active || this.seriesOverviewActive) return;
            this.viewer.terrainProvider = provider;
            this.keepRendering();
        });

        subscribeColorMode(() => {
            if (!this.viewer) return;
            this.replaceImagery();
            this.keepRendering();
        });
        subscribeAnimationControls(() => {
            const state = getAnimationControlState();
            if (state.commandVersion === this.animationCommandVersion) return;
            this.animationCommandVersion = state.commandVersion;
            if (!this.active) return;

            if (state.selectedLinkKey !== this.activeSelectedLinkKey) {
                this.applyShardAnimationSelection();
                return;
            }
            if (state.playback === 'paused') {
                this.pauseShardAnimations();
            } else if (state.playback === 'playing') {
                this.resumeShardAnimations();
            }
        });
    }

    show(): void {
        if (this.active) return;
        this.active = true;
        this.leafletMap.getContainer().style.visibility = "hidden";
        this.container.classList.add("map3d-active");
        reportViewMode("3d");

        if (!this.viewer) this.createViewer();
        this.viewer!.useDefaultRenderLoop = true;
        this.viewer!.resize();
        this.keepRendering();
        this.syncCameraFromLeaflet(false);
        void this.syncCameraFromLeafletTerrain(false);
        this.syncRouteControls();
        void this.mirrorLeafletLayers();

        this.leafletMap.on("layeradd layerremove", this.handleLeafletLayerChange);
        this.leafletMap.on("moveend", this.handleLeafletMoveEnd);
    }

    hide(): void {
        if (!this.active) return;
        this.active = false;
        this.stopShardAnimations();
        if (getAnimationControlState().available) reportAnimationPlayback('ended');
        this.closePopup();
        this.leafletMap.off("layeradd layerremove", this.handleLeafletLayerChange);
        this.leafletMap.off("moveend", this.handleLeafletMoveEnd);
        this.syncLeafletFromCamera();
        if (this.viewer) this.viewer.useDefaultRenderLoop = false;
        this.container.classList.remove("map3d-active");
        this.leafletMap.getContainer().style.visibility = "";
        this.leafletMap.invalidateSize();
        set3DViewRequested(false);
        reportViewMode("2d");
    }

    private createViewer(): void {
        this.viewer = new Viewer(this.container, {
            baseLayer: false,
            terrainProvider: this.siteTerrainProvider,
            animation: false,
            timeline: false,
            baseLayerPicker: false,
            geocoder: false,
            homeButton: false,
            sceneModePicker: false,
            navigationHelpButton: false,
            fullscreenButton: false,
            infoBox: false,
            selectionIndicator: false,
            // A still globe costs nothing: frames are drawn when the camera,
            // the tiles or the shards have changed.
            requestRenderMode: true,
            maximumRenderTimeChange: Number.POSITIVE_INFINITY,
        });
        this.replaceImagery();

        const scene = this.viewer.scene;
        scene.globe.depthTestAgainstTerrain = true;
        scene.globe.showGroundAtmosphere = true;
        scene.screenSpaceCameraController.minimumZoomDistance = 20;
        scene.backgroundColor = getColorMode() === "dark"
            ? Color.fromCssColorString("#070b12")
            : Color.fromCssColorString("#b8d8ef");

        this.createControlHost();
        this.clickHandler = new ScreenSpaceEventHandler(scene.canvas);
        this.clickHandler.setInputAction((movement: { position: Cartesian2 }) => {
            const picked = scene.pick(movement.position) as { id?: Entity } | undefined;
            const entity = picked?.id;
            const linkKey = entity ? this.linkKeyByEntityId.get(entity.id) : undefined;
            if (linkKey && getAnimationControlState().linkSelectionEnabled) {
                selectAnimationLink(linkKey);
                this.closePopup();
                return;
            }
            const clickAction = entity ? this.clickActionByEntityId.get(entity.id) : undefined;
            if (clickAction) {
                clickAction();
                return;
            }
            const html = entity ? this.popupByEntityId.get(entity.id)?.() : undefined;
            if (html) this.openPopup(movement.position, html);
            else this.closePopup();
        }, ScreenSpaceEventType.LEFT_CLICK);
        this.clickHandler.setInputAction((movement: { endPosition: Cartesian2 }) => {
            this.hoverPosition = Cartesian2.clone(movement.endPosition, this.hoverPosition ?? new Cartesian2());
            this.hoverTimer ??= setTimeout(() => this.updateHoverCursor(), HOVER_PICK_INTERVAL_MS);
        }, ScreenSpaceEventType.MOUSE_MOVE);

        this.viewer.camera.moveStart.addEventListener(() => { this.cameraMoving = true; });
        this.viewer.camera.moveEnd.addEventListener(() => { this.cameraMoving = false; });
        scene.preUpdate.addEventListener(() => this.advanceShards());
    }

    // Picking draws the scene once more, so it waits until the pointer and the
    // camera have had their frame, and never runs during a drag.
    private updateHoverCursor(): void {
        this.hoverTimer = null;
        if (!this.viewer || !this.active || !this.hoverPosition || this.cameraMoving) return;
        const { scene } = this.viewer;
        const picked = scene.pick(this.hoverPosition) as { id?: Entity } | undefined;
        const entity = picked?.id;
        const interactive = Boolean(entity && (
            this.popupByEntityId.has(entity.id)
            || this.clickActionByEntityId.has(entity.id)
        ));
        scene.canvas.style.cursor = interactive ? "pointer" : "";
    }

    private keepRendering(): void {
        this.settleUntil = performance.now() + SETTLE_RENDER_MS;
    }

    private replaceImagery(): void {
        if (!this.viewer) return;
        this.viewer.imageryLayers.removeAll();
        this.viewer.imageryLayers.addImageryProvider(createImageryProvider(getColorMode()));
        this.viewer.scene.backgroundColor = getColorMode() === "dark"
            ? Color.fromCssColorString("#070b12")
            : Color.fromCssColorString("#b8d8ef");
    }

    private createControlHost(): void {
        this.controlHost = document.createElement("div");
        this.controlHost.className = "map3d-leaflet-controls";
        this.seasonToggle = document.createElement("button");
        this.seasonToggle.type = "button";
        this.seasonToggle.className = "map3d-season-toggle";
        this.seasonToggle.title = t("map.select_series");
        this.seasonToggle.setAttribute("aria-label", t("map.select_series"));
        this.seasonToggle.setAttribute("aria-expanded", "false");
        this.seasonToggle.addEventListener("click", () => {
            this.waveControl?.classList.remove("is-open");
            this.waveToggle?.setAttribute("aria-expanded", "false");
            const open = this.controlHost?.classList.toggle("is-season-open") ?? false;
            this.seasonToggle?.setAttribute("aria-expanded", String(open));
        });
        this.seasonMenu = document.createElement("div");
        this.seasonMenu.className = "map3d-season-menu";
        this.seasonMenu.setAttribute("role", "radiogroup");
        this.seasonMenu.setAttribute("aria-label", t("map.select_series"));
        for (const seriesId of getAllSeriesIds()) {
            const metadata = getSeriesMetadata(seriesId);
            const option = document.createElement("button");
            option.type = "button";
            option.className = "map3d-season-option";
            option.setAttribute("role", "radio");
            option.setAttribute("aria-checked", "false");
            option.textContent = metadata?.year
                ? `${metadata.year} · ${metadata.name}`
                : metadata?.name ?? seriesId;
            option.addEventListener("click", () => {
                navigate(`#/${seriesId}`);
                this.controlHost?.classList.remove("is-season-open");
                this.seasonToggle?.setAttribute("aria-expanded", "false");
            });
            this.seasonButtons.set(seriesId, option);
            this.seasonMenu.appendChild(option);
        }
        this.controlHost.append(this.seasonToggle, this.seasonMenu);
        this.createWaveControl();
        this.container.appendChild(this.controlHost);
    }

    private createWaveControl(): void {
        if (!this.controlHost) return;
        this.waveControl = document.createElement("div");
        this.waveControl.className = "map3d-wave-control";
        this.waveToggle = document.createElement("button");
        this.waveToggle.type = "button";
        this.waveToggle.className = "map3d-wave-toggle";
        this.waveToggle.title = t("site.all_waves");
        this.waveToggle.setAttribute("aria-label", t("site.all_waves"));
        this.waveToggle.setAttribute("aria-expanded", "false");
        this.waveToggle.addEventListener("click", () => {
            this.controlHost?.classList.remove("is-season-open");
            this.seasonToggle?.setAttribute("aria-expanded", "false");
            const open = this.waveControl?.classList.toggle("is-open") ?? false;
            this.waveToggle?.setAttribute("aria-expanded", String(open));
        });
        this.waveMenu = document.createElement("div");
        this.waveMenu.className = "map3d-wave-menu";
        this.waveMenu.setAttribute("role", "radiogroup");
        this.waveMenu.setAttribute("aria-label", t("site.all_waves"));
        this.waveControl.append(this.waveToggle, this.waveMenu);
        this.controlHost.appendChild(this.waveControl);
    }

    private syncSeasonControl(): void {
        const seriesId = window.location.hash.split("/")[1];
        for (const [buttonSeriesId, button] of this.seasonButtons) {
            const active = buttonSeriesId === seriesId;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-checked", String(active));
        }
    }

    private syncWaveControl(): void {
        if (!this.waveControl || !this.waveMenu) return;
        const [, seriesId, siteNavigationId, waveId] = window.location.hash.split("/");
        if (!seriesId || !siteNavigationId) {
            this.waveControl.classList.remove("has-waves", "is-open");
            this.waveToggle?.setAttribute("aria-expanded", "false");
            this.currentWaveSiteKey = "";
            return;
        }
        const siteId = `${seriesId}-${siteNavigationId}`;
        const waveLayers = (getSiteLayers(seriesId, siteId) ?? []).filter(layer => (
            !layer.isOverlay && !layer.hideFromControl
        ));
        if (waveLayers.length < 2) {
            this.waveControl.classList.remove("has-waves", "is-open");
            this.waveToggle?.setAttribute("aria-expanded", "false");
            this.currentWaveSiteKey = "";
            return;
        }
        const routeKey = `${seriesId}/${siteNavigationId}`;
        if (this.currentWaveSiteKey !== routeKey) {
            this.currentWaveSiteKey = routeKey;
            this.waveMenu.replaceChildren();
            for (const waveLayer of waveLayers) {
                const option = document.createElement("button");
                option.type = "button";
                option.className = "map3d-wave-option";
                option.setAttribute("role", "radio");
                option.dataset.waveId = waveLayer.id;
                option.textContent = waveLayer.label;
                option.addEventListener("click", () => {
                    const suffix = waveLayer.id === "all" ? "" : `/${waveLayer.id}`;
                    navigate(`#/${seriesId}/${siteNavigationId}${suffix}`);
                    this.waveControl?.classList.remove("is-open");
                    this.waveToggle?.setAttribute("aria-expanded", "false");
                });
                this.waveMenu.appendChild(option);
            }
        }
        this.waveControl.classList.add("has-waves");
        const activeWaveId = waveId || "all";
        this.waveMenu.querySelectorAll<HTMLButtonElement>(".map3d-wave-option").forEach(button => {
            const active = button.dataset.waveId === activeWaveId;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-checked", String(active));
        });
    }

    private syncRouteControls(): void {
        this.syncSeasonControl();
        this.syncWaveControl();
    }

    private openPopup(position: Cartesian2, html: string): void {
        this.closePopup();
        const popup = document.createElement("div");
        popup.className = "map3d-popup";
        popup.style.left = `${position.x}px`;
        popup.style.top = `${position.y}px`;

        const close = document.createElement("button");
        close.type = "button";
        close.className = "map3d-popup-close";
        close.textContent = "×";
        close.setAttribute("aria-label", "Close");
        close.addEventListener("click", event => {
            event.stopPropagation();
            this.closePopup();
        });

        const content = document.createElement("div");
        content.innerHTML = html;
        popup.append(close, content);
        this.container.appendChild(popup);
        this.popup = popup;
    }

    private closePopup(): void {
        this.popup?.remove();
        this.popup = null;
    }

    private syncCameraFromLeaflet(animate: boolean, groundHeight = 0): void {
        if (!this.viewer) return;
        const center = this.leafletMap.getCenter();
        const height = leafletZoomToCameraHeight(
            this.leafletMap.getZoom(),
            center.lat,
            this.container.clientHeight,
        );
        const target = Cartesian3.fromDegrees(center.lng, center.lat, groundHeight);
        const offset = new HeadingPitchRange(
            0,
            this.leafletMap.getZoom() >= 8
                ? CesiumMath.toRadians(-50)
                : CesiumMath.toRadians(-90),
            height,
        );
        if (animate) {
            this.viewer.camera.flyToBoundingSphere(new BoundingSphere(target, 1), {
                duration: 1,
                offset,
                complete: () => this.viewer?.camera.lookAtTransform(Matrix4.IDENTITY),
            });
        } else {
            this.viewer.camera.lookAt(target, offset);
            this.viewer.camera.lookAtTransform(Matrix4.IDENTITY);
        }
    }

    private async syncCameraFromLeafletTerrain(animate: boolean): Promise<void> {
        const center = this.leafletMap.getCenter();
        const [route] = await this.groundRoutes([[
            { lng: center.lng, lat: center.lat, arcHeight: 0 },
        ]]);
        if (!this.viewer || !this.active || this.seriesOverviewActive) return;
        if (!this.leafletMap.getCenter().equals(center)) return;
        this.syncCameraFromLeaflet(animate, route[0]?.groundHeight ?? 0);
    }

    private syncLeafletFromCamera(): void {
        if (!this.viewer) return;
        const canvas = this.viewer.scene.canvas;
        const centerPixel = new Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2);
        const ray = this.viewer.camera.getPickRay(centerPixel);
        const ground = ray ? this.viewer.scene.globe.pick(ray, this.viewer.scene) : undefined;
        const cartographic = ground
            ? this.viewer.scene.globe.ellipsoid.cartesianToCartographic(ground)
            : this.viewer.camera.positionCartographic;
        const lat = CesiumMath.toDegrees(cartographic.latitude);
        const lng = CesiumMath.toDegrees(cartographic.longitude);
        const height = Math.max(20, this.viewer.camera.positionCartographic.height);
        const zoom = cameraHeightToLeafletZoom(height, lat, this.container.clientHeight);
        this.leafletMap.setView([lat, lng], zoom, { animate: false } as L.ZoomPanOptions);
    }

    private followLeafletCamera(): void {
        if (this.active && !this.seriesOverviewActive) this.syncCameraFromLeaflet(true);
    }

    private scheduleRemirror(): void {
        if (!this.active) return;
        if (this.remirrorTimer) clearTimeout(this.remirrorTimer);
        this.remirrorTimer = setTimeout(() => {
            this.syncRouteControls();
            void this.mirrorLeafletLayers();
        }, 150);
    }

    private clearMirroredLayers(): void {
        this.mirrorGeneration++;
        this.stopShardAnimations();
        this.closePopup();
        this.popupByEntityId.clear();
        this.clickActionByEntityId.clear();
        this.linkKeyByEntityId.clear();
        this.linkEntities.length = 0;
        this.viewer?.entities.removeAll();
        this.keepRendering();
    }

    private async mirrorLeafletLayers(): Promise<void> {
        if (!this.viewer || !this.active) return;
        this.clearMirroredLayers();
        const generation = this.mirrorGeneration;
        const links: Array<{ layer: L.Polyline; route: RoutePoint[] }> = [];
        const animations: ShardAnimation[] = [];
        const staticShards: Array<{ marker: L.Marker; route: RoutePoint[] }> = [];
        const seriesLocations: L.LatLng[] = [];

        // One change for the whole view instead of one for every portal
        this.viewer.entities.suspendEvents();
        this.leafletMap.eachLayer(layer => {
            if (layer instanceof ShardMotionLayer) {
                animations.push(...layer.tracks.map(buildShardAnimation));
                return;
            }

            if (layer instanceof L.Marker) {
                if (layer.options.pane === "shardPane") {
                    const position = layer.getLatLng();
                    staticShards.push({
                        marker: layer,
                        route: [{ lng: position.lng, lat: position.lat, arcHeight: 0 }],
                    });
                    return;
                }
                const entity = this.mirrorMarker(layer);
                if (entity && isSeriesMarker(layer)) seriesLocations.push(layer.getLatLng());
                return;
            }

            if (layer instanceof L.CircleMarker) {
                this.mirrorCircleMarker(layer);
                return;
            }

            if (layer instanceof L.Polyline) {
                const latLngs = flattenLatLngs(layer.getLatLngs());
                if (latLngs.length >= 2) links.push({ layer, route: sampleRoute(latLngs) });
            }
        });
        this.viewer.entities.resumeEvents();

        if (seriesLocations.length > 0) {
            this.seriesOverviewActive = true;
            this.viewer.terrainProvider = this.overviewTerrainProvider;
            this.showSeriesGlobe(seriesLocations);
        } else {
            this.seriesOverviewActive = false;
            this.viewer.terrainProvider = this.siteTerrainProvider;
        }

        const groundedRoutes = await this.groundRoutes([
            ...links.map(link => link.route),
            ...animations.map(animation => animation.points),
            ...staticShards.map(shard => shard.route),
        ]);
        if (!this.viewer || !this.active || generation !== this.mirrorGeneration) return;

        this.viewer.entities.suspendEvents();
        links.forEach((link, index) => this.mirrorPolyline(link.layer, groundedRoutes[index]));
        const groundedAnimations = animations.map((animation, index): GroundedShardAnimation => ({
            ...animation,
            points: groundedRoutes[links.length + index],
        }));
        const staticShardOffset = links.length + animations.length;
        staticShards.forEach((shard, index) => {
            const point = groundedRoutes[staticShardOffset + index][0];
            const entity = this.createShardEntity(
                point.lng,
                point.lat,
                point.groundHeight + point.arcHeight,
            );
            this.registerPopup(entity, getBoundPopupHtml(shard.marker));
        });
        this.viewer.entities.resumeEvents();
        this.keepRendering();
        this.startShardAnimations(groundedAnimations);
    }

    private showSeriesGlobe(locations: L.LatLng[]): void {
        if (!this.viewer) return;
        const [lng, lat] = getSeriesGlobeCenter(locations);
        this.viewer.camera.setView({
            destination: Cartesian3.fromDegrees(lng, lat, SERIES_GLOBE_CAMERA_HEIGHT_METERS),
            orientation: {
                heading: 0,
                pitch: CesiumMath.toRadians(-90),
                roll: 0,
            },
        });
    }

    private mirrorMarker(marker: L.Marker): Entity | null {
        if (!this.viewer) return null;
        const icon = marker.options.icon;
        if (!icon) return null;
        const iconOptions = icon.options as L.DivIconOptions & L.IconOptions;
        const image = getMarkerImage(marker as MirrorMarker, iconOptions);
        if (!image) return null;
        const size = normalizePoint(iconOptions.iconSize) ?? [40, 40];
        const location = marker.getLatLng();
        const markerPosition = Cartesian3.fromDegrees(location.lng, location.lat);
        const terrainAligned = marker.options.pane === "targetPane";
        const seriesMarker = isSeriesMarker(marker);
        const seriesBadge = (marker as MirrorMarker)._map3dBadge ?? "";
        const seriesPin = seriesMarker
            ? createSeriesMarkerImage(
                image,
                (marker as MirrorMarker)._map3dAccentColor ?? "#a9b4c0",
                seriesBadge,
                (marker as MirrorMarker)._map3dWinnerImageUrl,
                (marker as MirrorMarker)._map3dLabel ?? "",
            )
            : null;
        const surfaceNormal = seriesMarker
            ? Ellipsoid.WGS84.geodeticSurfaceNormal(markerPosition, new Cartesian3())
            : undefined;
        const toCamera = new Cartesian3();
        const visibleOnCurrentHemisphere = seriesMarker
            ? new CallbackProperty(() => {
                if (!this.viewer || !surfaceNormal) return false;
                Cartesian3.subtract(this.viewer.camera.positionWC, markerPosition, toCamera);
                return Cartesian3.dot(surfaceNormal, toCamera) > 0;
            }, false)
            : undefined;
        let entity: Entity;

        if (terrainAligned) {
            const width = TARGET_SIZE_METERS;
            const height = width * size[1] / Math.max(1, size[0]);
            entity = this.viewer.entities.add({
                id: this.entityId("target"),
                rectangle: {
                    coordinates: rectangleAround(location.lng, location.lat, width, height),
                    material: new ImageMaterialProperty({
                        image,
                        transparent: true,
                        color: Color.WHITE.withAlpha(marker.options.opacity ?? 1),
                    }),
                    height: TARGET_TERRAIN_OFFSET_METERS,
                    heightReference: HeightReference.RELATIVE_TO_GROUND,
                },
            });
        } else {
            entity = this.viewer.entities.add({
                id: this.entityId("marker"),
                position: markerPosition,
                billboard: {
                    show: visibleOnCurrentHemisphere,
                    image: seriesPin?.initial ?? image,
                    width: seriesMarker ? seriesPin?.width : size[0],
                    height: seriesMarker ? seriesPin?.height : size[1],
                    color: Color.WHITE.withAlpha(marker.options.opacity ?? 1),
                    horizontalOrigin: HorizontalOrigin.CENTER,
                    verticalOrigin: seriesMarker ? VerticalOrigin.BOTTOM : VerticalOrigin.CENTER,
                    heightReference: HeightReference.CLAMP_TO_GROUND,
                    scaleByDistance: seriesMarker
                        ? new NearFarScalar(500_000, 1, 20_000_000, seriesBadge ? 0.58 : 0.9)
                        : undefined,
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                },
            });
        }
        const canNavigate = seriesMarker && Boolean((marker as MirrorMarker)._map3dNavigate);
        this.registerPopup(
            entity,
            seriesMarker && !canNavigate ? getBoundTooltipHtml(marker) : getBoundPopupHtml(marker),
        );
        if (seriesMarker) {
            if (canNavigate) this.clickActionByEntityId.set(entity.id, () => marker.fire("click"));
            void seriesPin?.ready.then(imageUrl => {
                if (entity.billboard) entity.billboard.image = new ConstantProperty(imageUrl);
                this.keepRendering();
            });
        }
        return entity;
    }

    private mirrorCircleMarker(circle: L.CircleMarker): void {
        if (!this.viewer) return;
        const location = circle.getLatLng();
        const options = circle.options;
        const outline = colorFromCss(options.color ?? "#3388ff", options.opacity ?? 1);
        const entity = this.viewer.entities.add({
            id: this.entityId("portal"),
            position: Cartesian3.fromDegrees(location.lng, location.lat),
            point: {
                pixelSize: PORTAL_HIT_SIZE_PIXELS,
                color: Color.WHITE.withAlpha(0.01),
                heightReference: HeightReference.CLAMP_TO_GROUND,
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
            polyline: {
                positions: getTerrainRingCoordinates(
                    location.lng,
                    location.lat,
                    PORTAL_CONTROL_RADIUS_METERS,
                ).map(point => Cartesian3.fromDegrees(point.lng, point.lat)),
                width: Math.max(2, options.weight ?? 3),
                material: outline,
                // Ground polylines only accept GEODESIC or RHUMB. NONE makes
                // Cesium stop the entire render loop while creating geometry.
                arcType: ArcType.GEODESIC,
                clampToGround: true,
            },
        });
        this.registerPopup(entity, getBoundPopupHtml(circle));
    }

    private mirrorPolyline(polyline: L.Polyline, route: GroundedTerrainRoutePoint[]): void {
        if (!this.viewer) return;
        const positions = route.map(point => Cartesian3.fromDegrees(
            point.lng,
            point.lat,
            point.groundHeight + point.arcHeight,
        ));
        const options = polyline.options;
        const color = colorFromCss(options.color ?? "#3388ff", options.opacity ?? 1);
        const entity = this.viewer.entities.add({
            id: this.entityId("link"),
            polyline: {
                positions,
                width: Math.max(2, options.weight ?? 3),
                // In 3D the height of the arc communicates the route type;
                // keeping Leaflet's dash pattern breaks that depth cue.
                material: color,
                arcType: ArcType.NONE,
                clampToGround: false,
            },
        });
        this.registerPopup(entity, getBoundPopupHtml(polyline));
        const linkKey = (polyline as SelectablePolyline)._shardPathKey;
        if (linkKey) {
            this.linkKeyByEntityId.set(entity.id, linkKey);
            this.linkEntities.push({
                entity,
                linkKey,
                baseWidth: Math.max(2, options.weight ?? 3),
            });
        }
    }

    private createShardEntity(lng: number, lat: number, absoluteHeight: number): Entity {
        if (!this.viewer) throw new Error("Cannot create a shard before the Cesium viewer exists");
        return this.viewer.entities.add({
            id: this.entityId("shard"),
            position: Cartesian3.fromDegrees(
                lng,
                lat,
                absoluteHeight + SHARD_MODEL_GROUND_OFFSET_METERS,
            ),
            model: {
                uri: SHARD_MODEL_URI,
                scale: SHARD_MODEL_SCALE,
                runAnimations: false,
                distanceDisplayCondition: new DistanceDisplayCondition(0, SHARD_MODEL_MAX_DISTANCE_METERS),
            },
            billboard: {
                image: shardIconUrl,
                width: SHARD_LOGO_SIZE_PIXELS,
                height: SHARD_LOGO_SIZE_PIXELS,
                horizontalOrigin: HorizontalOrigin.CENTER,
                verticalOrigin: VerticalOrigin.CENTER,
                heightReference: HeightReference.NONE,
                distanceDisplayCondition: new DistanceDisplayCondition(
                    SHARD_LOGO_MIN_DISTANCE_METERS,
                    Number.POSITIVE_INFINITY,
                ),
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
        });
    }

    private startShardAnimations(animations: GroundedShardAnimation[]): void {
        if (!this.viewer || animations.length === 0) return;
        this.stopShardAnimations();
        const { scene } = this.viewer;
        const logos = scene.primitives.add(new BillboardCollection({ scene })) as BillboardCollection;
        this.motionShardLogos = logos;
        this.motionShards = animations.map(animation => {
            const position = new Cartesian3();
            placeAlongPath(animation, 0, position);
            const logo = logos.add({
                position,
                image: shardIconUrl,
                width: SHARD_LOGO_SIZE_PIXELS,
                height: SHARD_LOGO_SIZE_PIXELS,
                distanceDisplayCondition: new DistanceDisplayCondition(
                    SHARD_LOGO_MIN_DISTANCE_METERS,
                    Number.POSITIVE_INFINITY,
                ),
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
            });
            return { animation, logo, position };
        });
        this.applyShardAnimationSelection(false);
        this.keepRendering();

        if (getAnimationControlState().playback === 'paused') return;
        reportAnimationPlayback('playing');
        this.shardAnimationTimer = setTimeout(() => {
            this.shardAnimationTimer = null;
            this.resumeShardAnimations();
        }, SHARD_ANIMATION_START_DELAY_MS);
    }

    private resumeShardAnimations(): void {
        if (
            !this.viewer ||
            !this.active ||
            this.motionShards.length === 0 ||
            this.shardAnimationTimer ||
            this.shardAnimationRunning ||
            getAnimationControlState().playback !== 'playing'
        ) return;

        const longestDuration = Math.max(...this.motionShards.map(({ animation }) => animation.duration));
        if (this.shardAnimationElapsed >= longestDuration) this.shardAnimationElapsed = 0;
        this.shardAnimationLastTickAt = performance.now();
        this.shardAnimationRunning = true;
        this.viewer.scene.requestRender();
    }

    // Runs before each frame Cesium considers, drawn or not
    private advanceShards(): void {
        if (!this.viewer || !this.active) return;
        const { scene } = this.viewer;
        const now = performance.now();
        if (now < this.settleUntil) scene.requestRender();

        const { loop, playback, selectedLinkKey, speed } = getAnimationControlState();
        if (this.shardAnimationRunning && playback !== 'playing') this.shardAnimationRunning = false;
        if (this.shardAnimationRunning) {
            this.shardAnimationElapsed += (now - this.shardAnimationLastTickAt) * speed;
            this.shardAnimationLastTickAt = now;
            let allDone = true;
            for (const shard of this.motionShards) {
                if (!isOnLink(shard, selectedLinkKey)) continue;
                const { duration } = shard.animation;
                const progress = duration > 0 ? Math.min(1, this.shardAnimationElapsed / duration) : 1;
                if (progress < 1) allDone = false;
                placeAlongPath(shard.animation, progress, shard.position);
                shard.logo.position = shard.position;
            }
            if (allDone && loop) {
                this.shardAnimationElapsed = 0;
            } else if (allDone) {
                this.shardAnimationRunning = false;
                reportAnimationPlayback('ended');
            }
            scene.requestRender();
        }
        this.showNearbyShardModels(selectedLinkKey);
    }

    private showNearbyShardModels(selectedLinkKey: string | null): void {
        if (!this.viewer) return;
        const camera = this.viewer.camera.positionWC;
        const limit = SHARD_MODEL_MAX_DISTANCE_METERS ** 2;
        for (const shard of this.motionShards) {
            const near = isOnLink(shard, selectedLinkKey)
                && Cartesian3.distanceSquared(camera, shard.position) < limit;
            let entity = this.motionShardEntities.get(shard);
            if (!entity && near) {
                entity = this.viewer.entities.add({
                    id: this.entityId("moving-shard"),
                    position: new CallbackPositionProperty(() => shard.position, false),
                    model: {
                        uri: SHARD_MODEL_URI,
                        scale: SHARD_MODEL_SCALE,
                        runAnimations: false,
                    },
                });
                this.motionShardEntities.set(shard, entity);
                this.keepRendering();
            }
            if (entity && entity.show !== near) entity.show = near;
        }
    }

    private applyShardAnimationSelection(restart = true): void {
        const selectedLinkKey = getAnimationControlState().selectedLinkKey;
        this.activeSelectedLinkKey = selectedLinkKey;
        for (const shard of this.motionShards) shard.logo.show = isOnLink(shard, selectedLinkKey);
        this.linkEntities.forEach(({ entity, linkKey, baseWidth }) => {
            if (!entity.polyline) return;
            const selected = !selectedLinkKey || linkKey === selectedLinkKey;
            entity.polyline.width = new ConstantProperty(
                selectedLinkKey && selected ? Math.max(6, baseWidth + 2) : baseWidth,
            );
        });

        if (!restart) return;
        this.keepRendering();
        this.pauseShardAnimations();
        this.shardAnimationElapsed = 0;
        if (getAnimationControlState().playback === 'playing') this.resumeShardAnimations();
    }

    private pauseShardAnimations(): void {
        if (this.shardAnimationTimer) clearTimeout(this.shardAnimationTimer);
        this.shardAnimationTimer = null;
        this.shardAnimationRunning = false;
    }

    private async groundRoutes(
        routes: ReadonlyArray<ReadonlyArray<RoutePoint>>,
    ): Promise<GroundedTerrainRoutePoint[][]> {
        if (routes.length === 0) return [];
        await this.siteTerrainProviderReady;
        const terrainProvider = this.siteTerrainProvider;
        if (terrainProvider === this.overviewTerrainProvider) {
            return sampleRoutesTerrain(routes, async () => []);
        }

        return sampleRoutesTerrain(
            routes,
            async locations => {
                const positions = locations.map(location => Cartographic.fromDegrees(
                    location.lng,
                    location.lat,
                ));
                const sampled = await sampleTerrainMostDetailed(terrainProvider, positions, true);
                return sampled.map(position => position.height);
            },
            error => {
                console.warn("Unable to sample Cesium World Terrain; using a flat globe", error);
                this.siteTerrainProvider = this.overviewTerrainProvider;
                if (this.viewer && !this.seriesOverviewActive) {
                    this.viewer.terrainProvider = this.overviewTerrainProvider;
                }
            },
        );
    }

    private stopShardAnimations(): void {
        this.pauseShardAnimations();
        for (const entity of this.motionShardEntities.values()) this.viewer?.entities.remove(entity);
        this.motionShardEntities.clear();
        if (this.motionShardLogos) this.viewer?.scene.primitives.remove(this.motionShardLogos);
        this.motionShardLogos = null;
        this.motionShards = [];
        this.shardAnimationElapsed = 0;
        this.shardAnimationLastTickAt = 0;
        this.activeSelectedLinkKey = null;
    }

    private registerPopup(entity: Entity, popup: PopupSource | null): void {
        if (popup) this.popupByEntityId.set(entity.id, popup);
    }

    private entityId(kind: string): string {
        return `map3d-${kind}-${this.nextEntityId++}`;
    }
}

function flattenLatLngs(latLngs: L.LatLngExpression[] | L.LatLngExpression[][] | L.LatLngExpression[][][]): L.LatLng[] {
    const flattened = (latLngs as unknown[]).flat(Infinity);
    const result: L.LatLng[] = [];
    for (let index = 0; index < flattened.length;) {
        const item = flattened[index];
        if (item instanceof L.LatLng) {
            result.push(item);
            index++;
        } else if (typeof item === "number" && typeof flattened[index + 1] === "number") {
            result.push(L.latLng(item, flattened[index + 1] as number));
            index += 2;
        } else {
            index++;
        }
    }
    return result;
}

function sampleRoute(latLngs: L.LatLng[]): RoutePoint[] {
    const points: RoutePoint[] = [{ lng: latLngs[0].lng, lat: latLngs[0].lat, arcHeight: 0 }];
    for (let index = 1; index < latLngs.length; index++) {
        const from = latLngs[index - 1];
        const to = latLngs[index];
        const distance = from.distanceTo(to);
        const segments = Math.min(
            MAX_SAMPLES_PER_SEGMENT,
            Math.max(MIN_SAMPLES_PER_SEGMENT, Math.ceil(distance / PATH_SAMPLE_INTERVAL_METERS)),
        );
        for (let step = 1; step <= segments; step++) {
            const progress = step / segments;
            points.push({
                lng: interpolateLongitude(from.lng, to.lng, progress),
                lat: from.lat + (to.lat - from.lat) * progress,
                arcHeight: getLinkArcOffsetMeters(progress, distance),
            });
        }
    }
    return points;
}

function buildShardAnimation(track: ShardTrack): ShardAnimation {
    const points = sampleRoute(track.points);
    const cumulative = [0];
    for (let index = 1; index < points.length; index++) {
        cumulative.push(cumulative[index - 1] + L.latLng(points[index - 1].lat, points[index - 1].lng)
            .distanceTo(L.latLng(points[index].lat, points[index].lng)));
    }
    return {
        points,
        cumulative,
        totalDistance: cumulative[cumulative.length - 1],
        duration: track.duration,
        linkKeys: track.linkKeys,
    };
}

function isOnLink({ animation }: MotionShard, linkKey: string | null): boolean {
    return !linkKey || animation.linkKeys.includes(linkKey);
}

function placeAlongPath(animation: GroundedShardAnimation, progress: number, result: Cartesian3): void {
    const point = pointAlongPath(animation, progress);
    Cartesian3.fromDegrees(
        point.lng,
        point.lat,
        point.groundHeight + point.arcHeight + SHARD_MODEL_GROUND_OFFSET_METERS,
        undefined,
        result,
    );
}

function pointAlongPath(animation: GroundedShardAnimation, progress: number): GroundedTerrainRoutePoint {
    const { points, cumulative, totalDistance } = animation;
    if (progress <= 0 || totalDistance === 0) return points[0];
    if (progress >= 1) return points[points.length - 1];

    const targetDistance = progress * totalDistance;
    let segment = 1;
    while (segment < cumulative.length - 1 && cumulative[segment] < targetDistance) segment++;
    const segmentStart = cumulative[segment - 1];
    const segmentLength = cumulative[segment] - segmentStart || 1;
    const ratio = (targetDistance - segmentStart) / segmentLength;
    const from = points[segment - 1];
    const to = points[segment];
    return {
        lng: interpolateLongitude(from.lng, to.lng, ratio),
        lat: from.lat + (to.lat - from.lat) * ratio,
        arcHeight: from.arcHeight + (to.arcHeight - from.arcHeight) * ratio,
        groundHeight: from.groundHeight + (to.groundHeight - from.groundHeight) * ratio,
    };
}

function getMarkerImage(marker: MirrorMarker, iconOptions: L.DivIconOptions & L.IconOptions): string | null {
    if (marker._map3dImageUrl) return marker._map3dImageUrl;
    if (iconOptions.iconUrl) return iconOptions.iconUrl;
    const html = iconOptions.html;
    if (typeof html !== "string") return null;
    const trimmed = html.trim();
    if (trimmed.startsWith("<svg")) {
        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(trimmed)}`;
    }
    // Fallback for any composite DivIcon that has not provided explicit 3D
    // metadata: retain its primary image rather than dropping the marker.
    return trimmed.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ?? null;
}

function isSeriesMarker(marker: L.Marker): boolean {
    return marker.options.icon?.options.className?.includes("event-composite-marker") ?? false;
}

function createSeriesMarkerImage(
    imageUrl: string,
    accentColor: string,
    badge: string,
    winnerImageUrl?: string,
    label = "",
): { initial: string; ready: Promise<string>; width: number; height: number } {
    const canvas = document.createElement("canvas");
    const measurementContext = canvas.getContext("2d")!;
    measurementContext.font = "600 16px sans-serif";
    const labelWidth = label ? Math.ceil(measurementContext.measureText(label).width) + 12 : 0;
    const markerLogicalWidth = badge ? 100 : 60;
    const logicalWidth = Math.max(markerLogicalWidth, labelWidth);
    const markerLeft = (logicalWidth - markerLogicalWidth) / 2;
    const logicalHeight = label ? 104 : 80;
    const markerWidth = logicalWidth;
    const markerHeight = logicalHeight;
    canvas.width = logicalWidth * 2;
    canvas.height = logicalHeight * 2;
    const context = canvas.getContext("2d")!;

    const draw = (image?: HTMLImageElement, winnerImage?: HTMLImageElement) => {
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.save();
        context.scale(2, 2);
        context.shadowColor = "rgba(0, 0, 0, 0.8)";
        context.shadowBlur = 4;
        context.shadowOffsetY = 2;
        if (image) {
            const maxWidth = 50;
            const maxHeight = badge ? 54 : 70;
            const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
            const width = image.naturalWidth * scale;
            const height = image.naturalHeight * scale;
            const imageCenterY = badge ? 31 : 38;
            const imageX = logicalWidth / 2 - width / 2;
            const imageY = imageCenterY - height / 2;
            context.drawImage(image, imageX, imageY, width, height);
            if (badge) {
                context.globalCompositeOperation = "source-in";
                context.fillStyle = accentColor === "#a9b4c0" ? "#e8f4ff" : accentColor;
                context.fillRect(imageX, imageY, width, height);
                context.globalCompositeOperation = "source-over";
            }
        } else {
            context.fillStyle = "#ffffff";
            context.font = "700 12px sans-serif";
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText("XM", logicalWidth / 2, 34);
        }
        context.shadowColor = "transparent";

        if (badge) {
            context.beginPath();
            context.roundRect(markerLeft + 2, 63, markerLogicalWidth - 4, 12, 6);
            context.fillStyle = accentColor;
            context.fill();
            context.fillStyle = "#ffffff";
            const fontSize = Math.max(6.5, Math.min(9, 72 / Math.max(1, badge.length) + 3));
            context.font = `700 ${fontSize}px sans-serif`;
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText(badge, logicalWidth / 2, 69.5, markerLogicalWidth - 10);
        }

        if (winnerImage) {
            context.beginPath();
            const winnerCenterX = logicalWidth / 2 + markerLogicalWidth / 2 - 11;
            context.arc(winnerCenterX, 67, 10, 0, Math.PI * 2);
            context.fillStyle = "rgba(5, 12, 22, 0.96)";
            context.fill();
            context.lineWidth = 2;
            context.strokeStyle = accentColor;
            context.stroke();
            const scale = Math.min(15 / winnerImage.naturalWidth, 15 / winnerImage.naturalHeight);
            const width = winnerImage.naturalWidth * scale;
            const height = winnerImage.naturalHeight * scale;
            context.drawImage(winnerImage, winnerCenterX - width / 2, 67 - height / 2, width, height);
        }
        if (label) {
            context.shadowColor = "transparent";
            context.font = "600 16px sans-serif";
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.lineWidth = 3;
            context.lineJoin = "round";
            context.strokeStyle = "rgba(0, 0, 0, 0.92)";
            context.fillStyle = "#ffffff";
            context.strokeText(label, logicalWidth / 2, 93, logicalWidth - 8);
            context.fillText(label, logicalWidth / 2, 93, logicalWidth - 8);
        }
        context.restore();
    };

    draw();
    const initial = canvas.toDataURL("image/png");
    const loadImage = (url?: string): Promise<HTMLImageElement | undefined> => new Promise(resolve => {
        if (!url) {
            resolve(undefined);
            return;
        }
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(undefined);
        image.src = url;
    });
    const ready = Promise.all([loadImage(imageUrl), loadImage(winnerImageUrl)]).then(([image, winnerImage]) => {
        draw(image, winnerImage);
        return canvas.toDataURL("image/png");
    });
    return { initial, ready, width: markerWidth, height: markerHeight };
}

function rectangleAround(lng: number, lat: number, widthMeters: number, heightMeters: number): Rectangle {
    const halfLat = heightMeters / 2 / 111_320;
    const halfLng = widthMeters / 2 / (111_320 * Math.max(0.1, Math.cos(CesiumMath.toRadians(lat))));
    return Rectangle.fromDegrees(lng - halfLng, lat - halfLat, lng + halfLng, lat + halfLat);
}

function colorFromCss(css: string, alpha: number): Color {
    return (Color.fromCssColorString(css) ?? Color.CYAN).withAlpha(alpha);
}

// Leaflet tooltip/popup content may be a string, an element, or a function
// evaluated on open (used to defer building expensive portal and link tooltips).
function resolveLayerContent(layer: L.Layer, content: unknown): string | null {
    const resolved = typeof content === "function" ? (content as (source: L.Layer) => unknown)(layer) : content;
    if (typeof resolved === "string") return resolved;
    if (resolved instanceof HTMLElement) return resolved.outerHTML;
    return null;
}

// A city has hundreds of portals and links, and each popup is a long history:
// its HTML is made when someone opens it.
function getBoundPopupHtml(layer: L.Layer): PopupSource | null {
    const content = layer.getPopup?.()?.getContent();
    return content ? () => resolveLayerContent(layer, content) : null;
}

function getBoundTooltipHtml(layer: L.Layer): PopupSource | null {
    const content = layer.getTooltip?.()?.getContent();
    return content ? () => resolveLayerContent(layer, content) : null;
}

function normalizePoint(point: L.PointExpression | undefined): [number, number] | null {
    if (!point) return null;
    if (Array.isArray(point)) return [point[0], point[1]];
    if (point instanceof L.Point) return [point.x, point.y];
    return null;
}

function leafletZoomToCameraHeight(zoom: number, latitude: number, viewportHeight: number): number {
    const metersPerPixel = 156_543.03392 * Math.cos(CesiumMath.toRadians(latitude)) / (2 ** zoom);
    const visibleMeters = metersPerPixel * Math.max(320, viewportHeight);
    return Math.max(80, visibleMeters / (2 * Math.tan(CesiumMath.toRadians(30))));
}

function cameraHeightToLeafletZoom(height: number, latitude: number, viewportHeight: number): number {
    const visibleMeters = height * 2 * Math.tan(CesiumMath.toRadians(30));
    const metersPerPixel = visibleMeters / Math.max(320, viewportHeight);
    return Math.max(1, Math.min(20,
        Math.log2(156_543.03392 * Math.cos(CesiumMath.toRadians(latitude)) / metersPerPixel),
    ));
}

let view3dInstance: View3D | null = null;

export function show3DView(leafletMap: L.Map): void {
    if (!view3dInstance) view3dInstance = new View3D(leafletMap);
    view3dInstance.show();
}

export function hide3DView(): void {
    view3dInstance?.hide();
}
