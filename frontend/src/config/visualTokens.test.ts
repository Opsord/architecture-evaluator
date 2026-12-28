import { describe, expect, it } from "vitest";
import {
    CC_SCALE,
    CC_TIERS,
    SELECTION_COLORS,
    getCCColor,
    getCCTier,
    getSceneTheme,
} from "./visualTokens";

describe("visualTokens", () => {
    it("maps cyclomatic complexity thresholds to calibrated tiers", () => {
        expect(getCCTier(0)).toBe(CC_TIERS.low);
        expect(getCCTier(10)).toBe(CC_TIERS.low);
        expect(getCCTier(11)).toBe(CC_TIERS.medium);
        expect(getCCTier(20)).toBe(CC_TIERS.medium);
        expect(getCCTier(21)).toBe(CC_TIERS.high);
        expect(getCCTier(40)).toBe(CC_TIERS.high);
        expect(getCCTier(41)).toBe(CC_TIERS.veryHigh);
        expect(getCCColor(15)).toBe(CC_TIERS.medium.hex);
    });

    it("keeps selection/dependency colors semantically distinct from cyclomatic complexity colors", () => {
        const ccHexes = new Set(CC_SCALE.map((tier) => tier.hex.toLowerCase()));
        expect(ccHexes.has(SELECTION_COLORS.selected.toLowerCase())).toBe(false);
        expect(ccHexes.has(SELECTION_COLORS.outgoing.toLowerCase())).toBe(false);
        expect(ccHexes.has(SELECTION_COLORS.incoming.toLowerCase())).toBe(false);
    });

    it("returns distinct Light and Dark Blueprint 3D scene palettes", () => {
        const light = getSceneTheme(false);
        const dark = getSceneTheme(true);
        expect(light.isDark).toBe(false);
        expect(dark.isDark).toBe(true);
        expect(dark.gridColor).not.toBe(light.gridColor);
        expect(dark.edgeDefault).not.toBe(light.edgeDefault);
        expect(dark.plateBg).not.toBe(light.plateBg);
    });
});
