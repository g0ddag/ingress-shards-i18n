import seriesMetadataFile from "../../../conf/series_metadata.json" with { type: "json" };
import seriesGeocodeFile from "../../../gen/series_geocode.json" with { type: "json" };
import seriesResultsFile from "../../../conf/series_results.json" with { type: "json" };
import { CUSTOM_SERIES_ID } from "../constants.js";
import type { SeriesResult, SeriesMetadata, SeriesGeocode, SeriesSiteData, SiteData } from "../types/domain.js";

const seriesMetadata = seriesMetadataFile as unknown as { series: SeriesMetadata[] };
const seriesGeocode = seriesGeocodeFile as unknown as Record<string, { sites: Array<{ id: string; [key: string]: unknown }> }>;
const seriesResults = seriesResultsFile as unknown as { series: SeriesResult[] };
const seriesResultsById = new Map(seriesResults.series.map((result) => [result.seriesId, result]));

interface SeriesCacheEntry {
    metadata: SeriesMetadata;
    geocode: SeriesGeocode | null;
    data: SeriesSiteData | null;
}

const seriesCache: Record<string, SeriesCacheEntry> = {};
let defaultSeriesId: string | null = null;

export async function initDataStore(): Promise<void> {
    seriesCache[CUSTOM_SERIES_ID] = {
        metadata: {
            id: CUSTOM_SERIES_ID,
            name: "Custom",
        },
        geocode: {
            sites: {},
        },
        data: {},
    };

    for (const sm of seriesMetadata.series) {
        seriesCache[sm.id] = {
            metadata: sm,
            geocode: null,
            data: null,
        };
        if (sm.defaultView) {
            defaultSeriesId = sm.id;
        }
    }

    for (const [seriesId, geo] of Object.entries(seriesGeocode)) {
        if (seriesCache[seriesId]) {
            const sitesMap = geo.sites.reduce<Record<string, unknown>>((acc, site) => {
                acc[site.id] = site;
                return acc;
            }, {});

            seriesCache[seriesId].geocode = {
                sites: sitesMap,
            } as unknown as SeriesGeocode;
        }
    }

    if (!defaultSeriesId && seriesMetadata.series.length > 0) {
        defaultSeriesId = seriesMetadata.series[0].id;
    }
}

const pendingSeriesLoads = new Map<string, Promise<SeriesSiteData | null>>();

/**
 * Per-series processed data is emitted as its own JSON file (gen/data ->
 * dist/data) and fetched on demand, so the initial bundle only carries the
 * lightweight metadata and geocode tables.
 */
export async function loadSeriesData(seriesId: string | null | undefined): Promise<SeriesSiteData | null> {
    if (!seriesId) return null;

    const entry = seriesCache[seriesId];
    if (!entry) return null;
    if (seriesId === CUSTOM_SERIES_ID) return entry.data ?? {};
    if (entry.data) return entry.data;

    const pending = pendingSeriesLoads.get(seriesId);
    if (pending) return pending;

    const load = (async () => {
        try {
            const response = await fetch(new URL(`data/${seriesId}.json`, document.baseURI).href);
            if (!response.ok) {
                console.warn(`Could not load series data for ${seriesId}: HTTP ${response.status}`);
                return null;
            }
            const data = await response.json() as SeriesSiteData;
            entry.data = data;
            return data;
        } catch (error) {
            console.error(`Failed to fetch series data for ${seriesId}:`, error);
            return null;
        } finally {
            pendingSeriesLoads.delete(seriesId);
        }
    })();
    pendingSeriesLoads.set(seriesId, load);
    return load;
}

export function isSeriesDataLoaded(seriesId: string): boolean {
    return Boolean(seriesCache[seriesId]?.data);
}

export function getAllSeriesIds(): string[] {
    return Object.keys(seriesCache);
}

export function getDefaultSeriesId(): string | null {
    return defaultSeriesId;
}

export function getSeriesMetadata(seriesId: string): SeriesMetadata | undefined {
    return seriesCache[seriesId]?.metadata;
}

export function getSeriesGeocode(seriesId: string): SeriesGeocode | null | undefined {
    return seriesCache[seriesId]?.geocode;
}

export function getSiteData(seriesId: string, siteId: string): SiteData | undefined {
    const seriesEntry = seriesCache[seriesId];
    return seriesEntry?.data?.[siteId];
}

export function getSeriesResult(seriesId: string): SeriesResult | null {
    return seriesResultsById.get(seriesId) ?? null;
}

export interface CustomProcessedData {
    geocode: { sites: Array<{ id: string; [key: string]: unknown }> };
    data: SeriesSiteData;
}

export function addCustomData(processedData: CustomProcessedData): void {
    const { geocode, data } = processedData;

    for (const site of geocode.sites) {
        (seriesCache[CUSTOM_SERIES_ID].geocode as SeriesGeocode).sites[site.id] = site as unknown as import("../types/domain.js").SiteGeocodeEntry;
    }

    for (const [siteId, siteData] of Object.entries(data)) {
        seriesCache[CUSTOM_SERIES_ID].data![siteId] = siteData;
    }
}
