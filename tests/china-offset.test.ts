import test from "node:test";
import assert from "node:assert/strict";
import { isInMainlandChina, wgs84ToGcj02 } from "../src/js/ui/map/china-offset.ts";

test("GCJ-02 offset applies to mainland China only", () => {
    for (const [lat, lng] of [
        [39.9087, 116.3975], // Beijing
        [31.2364, 121.4586], // Shanghai
        [31.3111, 120.6213], // Suzhou
        [30.6320, 104.0547], // Chengdu
        [24.5348, 118.1593], // Xiamen
        [41.7848, 123.4163], // Shenyang
    ]) {
        assert.ok(isInMainlandChina(lat, lng), `${lat},${lng} should be mainland China`);
    }
    for (const [lat, lng] of [
        [22.3786, 114.1903], // Hong Kong
        [22.2135, 113.5551], // Macau
        [25.0330, 121.5654], // Taipei
        [24.4152, 118.2870], // Kinmen
        [37.5665, 126.9780], // Seoul
        [35.6762, 139.6503], // Tokyo
        [21.0278, 105.8342], // Hanoi
        [47.8864, 106.9057], // Ulaanbaatar
    ]) {
        assert.ok(!isInMainlandChina(lat, lng), `${lat},${lng} should not be mainland China`);
        assert.deepEqual(wgs84ToGcj02(lat, lng), { lat, lng });
    }
});

test("WGS-84 to GCJ-02 matches the published Beijing offset", () => {
    // Tiananmen: WGS-84 39.90872, 116.39748 -> GCJ-02 ~39.91012, 116.40372.
    const gcj = wgs84ToGcj02(39.90872, 116.39748);
    assert.ok(Math.abs(gcj.lat - 39.91012) < 0.0002, `lat ${gcj.lat}`);
    assert.ok(Math.abs(gcj.lng - 116.40372) < 0.0002, `lng ${gcj.lng}`);
});
