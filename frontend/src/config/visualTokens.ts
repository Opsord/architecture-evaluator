export const CANVAS_FONT_SANS = '"IBM Plex Sans", system-ui, -apple-system, sans-serif';
export const CANVAS_FONT_MONO =
    '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export interface CCTierToken {
    key: "low" | "medium" | "high" | "veryHigh";
    max: number;
    hex: string;
    twDot: string;
    twSwatch: string;
    twText: string;
    label: string;
    shortLabel: string;
    range: string;
    shortRange: string;
}

export const CC_TIERS = {
    low: {
        key: "low",
        max: 10,
        hex: "#10b981",
        twDot: "bg-emerald-500",
        twSwatch: "bg-emerald-500 border-emerald-600",
        twText: "text-emerald-800",
        label: "Low",
        shortLabel: "Low",
        range: "0–10",
        shortRange: "≤ 10",
    },
    medium: {
        key: "medium",
        max: 20,
        hex: "#f59e0b",
        twDot: "bg-amber-500",
        twSwatch: "bg-amber-400 border-amber-500",
        twText: "text-amber-800",
        label: "Moderate",
        shortLabel: "Med",
        range: "11–20",
        shortRange: "11–20",
    },
    high: {
        key: "high",
        max: 40,
        hex: "#f97316",
        twDot: "bg-orange-500",
        twSwatch: "bg-orange-500 border-orange-600",
        twText: "text-orange-800",
        label: "High",
        shortLabel: "High",
        range: "21–40",
        shortRange: "21–40",
    },
    veryHigh: {
        key: "veryHigh",
        max: Number.POSITIVE_INFINITY,
        hex: "#e11d48",
        twDot: "bg-rose-600",
        twSwatch: "bg-rose-600 border-rose-700",
        twText: "text-rose-800",
        label: "Very High",
        shortLabel: "Very High",
        range: "41+",
        shortRange: "> 40",
    },
} as const satisfies Record<string, CCTierToken>;

export const CC_SCALE: readonly CCTierToken[] = [
    CC_TIERS.low,
    CC_TIERS.medium,
    CC_TIERS.high,
    CC_TIERS.veryHigh,
];

export function getCCTier(cc: number): CCTierToken {
    if (cc <= CC_TIERS.low.max) return CC_TIERS.low;
    if (cc <= CC_TIERS.medium.max) return CC_TIERS.medium;
    if (cc <= CC_TIERS.high.max) return CC_TIERS.high;
    return CC_TIERS.veryHigh;
}

export function getCCColor(cc: number): string {
    return getCCTier(cc).hex;
}

export const SELECTION_COLORS = {
    selected: "#06deba",
    outgoing: "#0ea5e9",
    incoming: "#8b5cf6",
    violation: "#e11d48",
    violationHovered: "#fb7185",
    edgeDefault: "#17474a",
    edgeDefaultDark: "#68e0de",
    edgeConnected: "#20a8ac",
    edgeHovered: "#06deba",
    dimmed: "#051c1f",
    dimmedDark: "#17474a",
    dimmedOpacity: 0.25,
    dimmedOpacityDark: 0.26,
    /** Approximate composited color of #051c1f at 25% opacity over #f1fcfb for 2D legend swatches. */
    dimmedSwatch: "#b6c7c8",
    dimmedSwatchDark: "#24474a",
} as const;

export const SCENE_PALETTE = {
    codeCityBase: "#e2f7f5",
    codeCityBaseDark: "#072024",
    codeCityDistricts: ["#cdeee9", "#9ed7d4", "#5fa3a6"] as const,
    codeCityDistrictsDark: ["#0d2e33", "#144147", "#1c555c"] as const,
    districtEdge: "#175358",
    districtEdgeDark: "#20a8ac",
    districtEdgeHover: "#05c2a3",
    districtEmissiveHover: "#06deba",
    sectorWallSurface: "#175358",
    sectorWallSurfaceDark: "#20a8ac",
    sectorWallEdge: "#17848a",
    sectorWallEdgeDark: "#38eed0",
    inkDark: "#051c1f",
    inkLight: "#f1fcfb",
} as const;

export interface SceneThemeTokens {
    isDark: boolean;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    keyLightIntensity: number;
    fillLightColor: string;
    fillLightIntensity: number;
    gridColor: string;
    gridMinorOpacity: number;
    gridMajorOpacity: number;
    cubeEdge: string;
    cubeEdgeTextured: string;
    cubeEdgeOpacity: number;
    cubeDimmed: string;
    cubeDimmedOpacity: number;
    tooltipBg: string;
    tooltipText: string;
    tooltipBorder: string;
    violationTooltipBg: string;
    violationTooltipText: string;
    violationTooltipBorder: string;
    plateBg: string;
    plateText: string;
    ringSurfaceBlendTarget: string;
    ringSurfaceBlendFactor: number;
    floorOpacity: number;
    floorHoverOpacity: number;
    districtEdge: string;
    districtBase: string;
    districtLevels: readonly [string, string, string];
    sectorWallSurface: string;
    sectorWallEdge: string;
    edgeDefault: string;
    edgeDefaultOpacity: number;
    edgeDenseOpacity: number;
    roadColor: string;
    roadStripe: string;
}

export function getSceneTheme(isDark: boolean): SceneThemeTokens {
    if (isDark) {
        return {
            isDark: true,
            hemiSky: "#b4f9ed",
            hemiGround: "#0a2a2e",
            hemiIntensity: 0.78,
            keyLightIntensity: 1.05,
            fillLightColor: "#38eed0",
            fillLightIntensity: 0.34,
            gridColor: "#06deba",
            gridMinorOpacity: 0.08,
            gridMajorOpacity: 0.18,
            cubeEdge: "#cff8f5",
            cubeEdgeTextured: "#f1fcfb",
            cubeEdgeOpacity: 0.32,
            cubeDimmed: SELECTION_COLORS.dimmedDark,
            cubeDimmedOpacity: SELECTION_COLORS.dimmedOpacityDark,
            tooltipBg: "#092529",
            tooltipText: "#ecfdfb",
            tooltipBorder: "1px solid rgba(56, 238, 208, 0.35)",
            violationTooltipBg: "#4c0519",
            violationTooltipText: "#fecdd3",
            violationTooltipBorder: "1px solid rgba(251, 113, 133, 0.5)",
            plateBg: "rgba(7, 30, 34, 0.94)",
            plateText: "#ecfdfb",
            ringSurfaceBlendTarget: "#071f23",
            ringSurfaceBlendFactor: 0.72,
            floorOpacity: 0.22,
            floorHoverOpacity: 0.38,
            districtEdge: SCENE_PALETTE.districtEdgeDark,
            districtBase: SCENE_PALETTE.codeCityBaseDark,
            districtLevels: SCENE_PALETTE.codeCityDistrictsDark,
            sectorWallSurface: SCENE_PALETTE.sectorWallSurfaceDark,
            sectorWallEdge: SCENE_PALETTE.sectorWallEdgeDark,
            edgeDefault: SELECTION_COLORS.edgeDefaultDark,
            edgeDefaultOpacity: 0.22,
            edgeDenseOpacity: 0.09,
            roadColor: "#175358",
            roadStripe: "#38eed0",
        };
    }

    return {
        isDark: false,
        hemiSky: "#e6fffc",
        hemiGround: "#94a3b8",
        hemiIntensity: 0.72,
        keyLightIntensity: 0.95,
        fillLightColor: "#cff8f5",
        fillLightIntensity: 0.38,
        gridColor: "#17848a",
        gridMinorOpacity: 0.06,
        gridMajorOpacity: 0.14,
        cubeEdge: "#051c1f",
        cubeEdgeTextured: "#0b2e31",
        cubeEdgeOpacity: 0.28,
        cubeDimmed: SELECTION_COLORS.dimmed,
        cubeDimmedOpacity: SELECTION_COLORS.dimmedOpacity,
        tooltipBg: "#ffffff",
        tooltipText: "#17474a",
        tooltipBorder: "1px solid rgba(160, 239, 235, 0.9)",
        violationTooltipBg: "#fef2f2",
        violationTooltipText: "#b91c1c",
        violationTooltipBorder: "1px solid #fecaca",
        plateBg: "rgba(255, 255, 255, 0.94)",
        plateText: "#051c1f",
        ringSurfaceBlendTarget: "#ffffff",
        ringSurfaceBlendFactor: 0.72,
        floorOpacity: 0.24,
        floorHoverOpacity: 0.42,
        districtEdge: SCENE_PALETTE.districtEdge,
        districtBase: SCENE_PALETTE.codeCityBase,
        districtLevels: SCENE_PALETTE.codeCityDistricts,
        sectorWallSurface: SCENE_PALETTE.sectorWallSurface,
        sectorWallEdge: SCENE_PALETTE.sectorWallEdge,
        edgeDefault: SELECTION_COLORS.edgeDefault,
        edgeDefaultOpacity: 0.14,
        edgeDenseOpacity: 0.05,
        roadColor: "#175358",
        roadStripe: "#b4f9ed",
    };
}
