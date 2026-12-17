import * as L from "leaflet";
import type { AnimationPlaybackState } from "../react/animationControlStore.js";

export interface ShardTrack {
    points: L.LatLng[];
    linkKeys: string[];
    /** Time from the first portal to the last at 1x speed, in milliseconds */
    duration: number;
}

interface MovingShard extends ShardTrack {
    cumulative: number[];
    elapsed: number;
    running: boolean;
    latLng: L.LatLng;
    icon: HTMLImageElement | null;
}

interface ShardMotionLayerOptions extends L.LayerOptions {
    iconUrl: string;
}

// After a background tab wakes up, continue from where the shards were
// instead of jumping by the whole time it was away.
const MAX_FRAME_STEP_MS = 100;

/**
 * Every moving shard of a city or wave, moved together by one animation loop.
 *
 * A shard is a plain image that changes its transform alone. The routes are
 * already drawn as links, so nothing is projected or painted again per frame.
 */
export class ShardMotionLayer extends L.Layer {
    declare options: ShardMotionLayerOptions;
    private readonly shards: MovingShard[];
    private playback: AnimationPlaybackState | 'idle' = 'idle';
    private loop = false;
    private speed = 1;
    private selectedLinkKey: string | null = null;
    private frame: number | null = null;
    private lastTick = 0;
    private zooming = false;

    constructor(tracks: ShardTrack[], options: ShardMotionLayerOptions) {
        super(options);
        this.options = { pane: 'shardPane', ...options };
        this.shards = tracks.map(track => ({
            ...track,
            cumulative: cumulativeDistances(track.points),
            elapsed: 0,
            running: false,
            latLng: track.points[0],
            icon: null,
        }));
    }

    get hasMotion(): boolean {
        return this.shards.length > 0;
    }

    get tracks(): readonly ShardTrack[] {
        return this.shards;
    }

    getBounds(): L.LatLngBounds {
        return L.latLngBounds(this.shards.flatMap(shard => shard.points));
    }

    onAdd(): this {
        const pane = this.getPane()!;
        for (const shard of this.shards) {
            const icon = L.DomUtil.create('img', 'shard-motion-icon leaflet-zoom-animated', pane);
            icon.src = this.options.iconUrl;
            icon.alt = '';
            shard.icon = icon;
        }
        this.zooming = false;
        this.placeAll();
        return this;
    }

    onRemove(): this {
        this.stop();
        for (const shard of this.shards) {
            shard.icon?.remove();
            shard.icon = null;
        }
        return this;
    }

    getEvents(): Record<string, L.LeafletEventHandlerFn> {
        return {
            zoom: this.placeAll,
            viewreset: this.placeAll,
            zoomend: this.handleZoomEnd,
            zoomanim: this.handleZoomAnimation as L.LeafletEventHandlerFn,
        };
    }

    /** Starts from the first portals, unless the shards are already on their way or were paused */
    startShardMotion(): void {
        if (this.playback === 'playing' || this.playback === 'paused') return;
        this.restart();
    }

    setPlaying(playing: boolean): void {
        if (!playing) {
            this.cancelFrame();
            this.publish('paused');
            return;
        }
        if (this.playback === 'playing') return;
        if (this.playback === 'paused' && this.shards.some(shard => shard.running)) {
            this.publish('playing');
            this.requestFrame();
            return;
        }
        this.restart();
    }

    setLoop(loop: boolean): void {
        this.loop = loop;
    }

    setSpeed(speed: number): void {
        this.speed = speed;
    }

    /** Shows and plays only the shards that travel along one link; null brings all of them back */
    selectLink(linkKey: string | null): void {
        if (this.selectedLinkKey === linkKey) return;
        this.selectedLinkKey = linkKey;
        const wasPaused = this.playback === 'paused';
        this.stop();
        if (wasPaused) this.playback = 'paused';
        else this.restart();
    }

    /** Sends the shards of one link along their route again */
    replayLink(linkKey: string): void {
        if (this.playback === 'paused' || !this.canPlay()) return;
        let started = false;
        for (const shard of this.shards) {
            if (shard.running || !shard.linkKeys.includes(linkKey)) continue;
            shard.elapsed = 0;
            shard.running = true;
            started = true;
        }
        if (!started) return;
        if (this.playback !== 'playing') this.publish('playing');
        this.requestFrame();
    }

    // The 3D view covers the map and moves its own shards
    private canPlay(): boolean {
        return Boolean(this._map) && this._map.getContainer().style.visibility !== 'hidden';
    }

    private restart(): void {
        if (!this.canPlay() || !this.hasMotion) return;
        for (const shard of this.shards) {
            const selected = !this.selectedLinkKey || shard.linkKeys.includes(this.selectedLinkKey);
            shard.elapsed = 0;
            shard.running = selected;
            shard.icon?.classList.toggle('is-hidden', !selected);
            this.place(shard);
        }
        if (this.playback !== 'playing') this.publish('playing');
        this.requestFrame();
    }

    private stop(): void {
        this.cancelFrame();
        this.playback = 'idle';
        for (const shard of this.shards) {
            shard.elapsed = 0;
            shard.running = false;
            shard.latLng = shard.points[0];
        }
    }

    private publish(playback: AnimationPlaybackState): void {
        this.playback = playback;
        this.fire('shardmotionstatechange', { playback });
    }

    private requestFrame(): void {
        if (this.frame !== null) return;
        this.lastTick = performance.now();
        this.frame = requestAnimationFrame(this.tick);
    }

    private cancelFrame(): void {
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        this.frame = null;
    }

    private readonly tick = (now: number): void => {
        this.frame = null;
        if (!this.canPlay()) {
            this.stop();
            return;
        }
        const step = Math.max(0, Math.min(now - this.lastTick, MAX_FRAME_STEP_MS)) * this.speed;
        this.lastTick = now;
        let moving = false;
        for (const shard of this.shards) {
            if (!shard.running) continue;
            shard.elapsed = Math.min(shard.elapsed + step, shard.duration);
            shard.running = shard.elapsed < shard.duration;
            moving ||= shard.running;
            shard.latLng = positionAt(shard);
            this.place(shard);
        }
        if (moving) this.frame = requestAnimationFrame(this.tick);
        else if (this.loop) this.restart();
        else this.publish('ended');
    };

    private place(shard: MovingShard): void {
        if (!shard.icon || this.zooming) return;
        if (shard.elapsed === 0) shard.latLng = shard.points[0];
        L.DomUtil.setPosition(shard.icon, this._map.latLngToLayerPoint(shard.latLng));
    }

    private placeAll(): void {
        this.shards.forEach(shard => this.place(shard));
    }

    private handleZoomEnd(): void {
        this.zooming = false;
        this.placeAll();
    }

    // During a zoom, CSS carries the images to where they will be; the
    // positions in between belong to it until the zoom has ended.
    private handleZoomAnimation(event: L.ZoomAnimEvent): void {
        this.zooming = true;
        const map = this._map as L.Map & {
            _latLngToNewLayerPoint(latLng: L.LatLng, zoom: number, center: L.LatLng): L.Point;
        };
        for (const shard of this.shards) {
            if (shard.icon) L.DomUtil.setPosition(shard.icon, map._latLngToNewLayerPoint(shard.latLng, event.zoom, event.center));
        }
    }
}

function cumulativeDistances(points: L.LatLng[]): number[] {
    const cumulative = [0];
    for (let index = 1; index < points.length; index++) {
        cumulative.push(cumulative[index - 1] + points[index - 1].distanceTo(points[index]));
    }
    return cumulative;
}

function positionAt({ points, cumulative, elapsed, duration }: MovingShard): L.LatLng {
    const target = cumulative[cumulative.length - 1] * (duration > 0 ? elapsed / duration : 1);
    let segment = 1;
    while (segment < cumulative.length - 1 && cumulative[segment] < target) segment++;
    const length = cumulative[segment] - cumulative[segment - 1];
    const ratio = length > 0 ? (target - cumulative[segment - 1]) / length : 1;
    const from = points[segment - 1];
    const to = points[segment];
    return L.latLng(from.lat + (to.lat - from.lat) * ratio, from.lng + (to.lng - from.lng) * ratio);
}
