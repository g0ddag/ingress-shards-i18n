import * as L from "leaflet";
import { wgs84ToGcj02 } from "./china-offset.js";

// Below this zoom the offset is under a few pixels and not worth correcting.
const MIN_CORRECTED_ZOOM = 8;

/**
 * A tile layer for GCJ-02 tiles: each tile inside mainland China is moved by
 * the GCJ-02 offset at its centre so the drawn features line up with WGS-84
 * markers. The offset changes slowly enough that seams stay sub-pixel.
 */
export const Gcj02TileLayer = L.TileLayer.extend({
    _getTilePos(this: any, coords: L.Coords): L.Point {
        const position: L.Point = (L.TileLayer.prototype as any)._getTilePos.call(this, coords);
        if (coords.z < MIN_CORRECTED_ZOOM || !this._map) return position;

        const tileSize: L.Point = this.getTileSize();
        const centre = coords.scaleBy(tileSize).add(tileSize.divideBy(2));
        const wgs = this._map.unproject(centre, coords.z);
        const gcj = wgs84ToGcj02(wgs.lat, wgs.lng);
        if (gcj.lat === wgs.lat && gcj.lng === wgs.lng) return position;

        const shift = this._map.project(L.latLng(gcj.lat, gcj.lng), coords.z).subtract(centre);
        return position.subtract(shift.round());
    },
}) as unknown as new (urlTemplate: string, options?: L.TileLayerOptions) => L.TileLayer;
