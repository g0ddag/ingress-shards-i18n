/*
 * Mainland China map data published by Google (and other Chinese providers) is
 * drawn in GCJ-02, which displaces features by a few hundred metres from the
 * WGS-84 coordinates used by Intel portals. Hong Kong, Macau and Taiwan are not
 * affected. OpenStreetMap, CARTO and Esri basemaps are WGS-84 everywhere.
 */

// Coarse outline of mainland China (lng, lat). Precision only matters for
// border tiles, where the offset is applied or not to a whole tile.
const MAINLAND_CHINA: Array<[number, number]> = [
    [135.1, 48.4], [131.0, 42.6], [129.6, 42.4], [128.0, 42.0], [124.4, 40.0],
    [123.5, 37.5], [123.0, 32.0], [123.5, 30.0], [122.0, 28.0], [120.3, 27.0],
    [119.95, 25.0], [118.8, 24.0], [117.5, 23.0], [116.0, 22.4], [114.5, 22.0],
    [113.0, 21.5], [111.5, 20.6], [111.2, 19.8], [110.2, 17.9], [108.4, 18.2],
    [108.5, 21.4], [107.9, 21.6], [106.7, 22.0], [105.5, 23.3], [103.9, 22.6],
    [102.2, 22.4], [101.6, 21.2], [100.1, 21.5], [98.9, 24.1], [97.5, 23.9],
    [98.7, 27.5], [97.4, 28.3], [96.0, 29.4], [92.0, 27.8], [89.0, 27.3],
    [86.0, 28.0], [82.0, 30.0], [79.0, 30.5], [78.5, 32.5], [78.0, 35.5],
    [75.5, 36.8], [74.5, 38.5], [73.5, 39.5], [75.0, 40.5], [80.0, 42.0],
    [80.5, 45.0], [82.5, 45.5], [83.0, 47.2], [85.5, 47.1], [87.5, 49.1],
    [90.0, 47.8], [91.0, 45.5], [95.3, 44.3], [96.4, 42.7], [100.0, 42.6],
    [105.0, 41.6], [107.5, 42.4], [111.8, 43.7], [111.5, 45.0], [114.0, 45.4],
    [116.7, 46.4], [117.5, 47.7], [115.5, 47.9], [116.0, 49.8], [117.8, 49.5],
    [120.5, 52.6], [123.0, 53.5], [126.0, 52.8], [127.6, 49.8], [130.6, 48.9],
    [131.0, 47.7], [134.7, 48.3],
];

// Areas inside the outline that are not offset: [west, south, east, north].
const UNSHIFTED_AREAS: Array<[number, number, number, number]> = [
    [113.82, 22.13, 114.45, 22.57], // Hong Kong
    [113.52, 22.10, 113.60, 22.22], // Macau
    [118.22, 24.36, 118.50, 24.53], // Kinmen
    [119.85, 25.90, 120.55, 26.40], // Matsu
];

function isInsidePolygon(lng: number, lat: number, polygon: Array<[number, number]>): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const [xi, yi] = polygon[i];
        const [xj, yj] = polygon[j];
        if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) {
            inside = !inside;
        }
    }
    return inside;
}

export function isInMainlandChina(lat: number, lng: number): boolean {
    if (!isInsidePolygon(lng, lat, MAINLAND_CHINA)) return false;
    return !UNSHIFTED_AREAS.some(([w, s, e, n]) => lng >= w && lng <= e && lat >= s && lat <= n);
}

const SEMI_MAJOR_AXIS = 6378245.0;
const ECCENTRICITY_SQUARED = 0.00669342162296594323;

function transformLat(x: number, y: number): number {
    let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    ret += (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
    ret += (20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin(y / 3.0 * Math.PI)) * 2.0 / 3.0;
    ret += (160.0 * Math.sin(y / 12.0 * Math.PI) + 320 * Math.sin(y * Math.PI / 30.0)) * 2.0 / 3.0;
    return ret;
}

function transformLng(x: number, y: number): number {
    let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    ret += (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
    ret += (20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin(x / 3.0 * Math.PI)) * 2.0 / 3.0;
    ret += (150.0 * Math.sin(x / 12.0 * Math.PI) + 300.0 * Math.sin(x / 30.0 * Math.PI)) * 2.0 / 3.0;
    return ret;
}

/** Converts a WGS-84 position to GCJ-02; positions outside mainland China are returned unchanged. */
export function wgs84ToGcj02(lat: number, lng: number): { lat: number; lng: number } {
    if (!isInMainlandChina(lat, lng)) return { lat, lng };
    const dLat = transformLat(lng - 105.0, lat - 35.0);
    const dLng = transformLng(lng - 105.0, lat - 35.0);
    const radLat = lat / 180.0 * Math.PI;
    let magic = Math.sin(radLat);
    magic = 1 - ECCENTRICITY_SQUARED * magic * magic;
    const sqrtMagic = Math.sqrt(magic);
    return {
        lat: lat + (dLat * 180.0) / ((SEMI_MAJOR_AXIS * (1 - ECCENTRICITY_SQUARED)) / (magic * sqrtMagic) * Math.PI),
        lng: lng + (dLng * 180.0) / (SEMI_MAJOR_AXIS / sqrtMagic * Math.cos(radLat) * Math.PI),
    };
}
