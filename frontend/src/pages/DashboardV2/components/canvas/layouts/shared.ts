import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { HexagonalRole } from "../../../../../types/analysis/ArchitecturalSignals.ts";
import { LayerAnnotation } from "../../../../../types/class/LayerAnnotation.ts";
import { JavaFileType } from "../../../../../types/class/JavaFileType.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";
import type {
    ConcentricRingSpec,
    CubeLayerInfo,
    CubeRingInfo,
    DependencyEdge,
    DistrictPlatformSpec,
    LayerFloorSpec,
    ModuleOption,
    SceneBounds,
} from "./types.ts";

export const GAP = 2;
export const MIN_SIZE = 1;
export const MAX_SIZE = 3;
export const DEFORMATION_FACTOR = 0.4;
export const MIN_LOC = 1;
export const MAX_LOC = 500;

export const TOP_MODULE_SWATCHES = [
    "#bae6fd", // sky-200
    "#99f6e4", // teal-200
    "#c7d2fe", // indigo-200
    "#fde68a", // amber-200
    "#fbcfe8", // pink-200
    "#ddd6fe", // violet-200
    "#a7f3d0", // emerald-200
    "#cbd5e1", // slate-300
] as const;

export interface PackedRect {
    id: string;
    width: number;
    depth: number;
    x: number;
    z: number;
}

export function buildModuleColorMap(moduleKeys: string[]): Map<string, string> {
    const sorted = [...new Set(moduleKeys)].sort((a, b) => a.localeCompare(b));
    const map = new Map<string, string>();
    sorted.forEach((key, idx) => {
        map.set(key, TOP_MODULE_SWATCHES[idx % TOP_MODULE_SWATCHES.length]);
    });
    return map;
}

/**
 * Shelf-packs a list of rectangles into a compact near-square bounding box with zero overlaps.
 */
export function packRectangles(
    items: { id: string; width: number; depth: number }[],
    gap: number,
): { rects: PackedRect[]; width: number; depth: number } {
    if (items.length === 0) {
        return { rects: [], width: 0, depth: 0 };
    }

    const sorted = [...items].sort((a, b) => b.depth - a.depth || b.width - a.width);
    const totalArea = sorted.reduce(
        (sum, item) => sum + (item.width + gap) * (item.depth + gap),
        0,
    );
    const maxItemWidth = Math.max(...sorted.map((item) => item.width));
    const targetRowWidth = Math.max(maxItemWidth, Math.sqrt(totalArea) * 1.15);

    const rects: PackedRect[] = [];
    let cursorX = 0;
    let cursorZ = 0;
    let rowDepth = 0;
    let maxRowWidth = 0;

    for (const item of sorted) {
        if (cursorX > 0 && cursorX + item.width > targetRowWidth) {
            maxRowWidth = Math.max(maxRowWidth, cursorX - gap);
            cursorX = 0;
            cursorZ += rowDepth + gap;
            rowDepth = 0;
        }
        rects.push({
            id: item.id,
            width: item.width,
            depth: item.depth,
            x: cursorX,
            z: cursorZ,
        });
        cursorX += item.width + gap;
        rowDepth = Math.max(rowDepth, item.depth);
    }

    maxRowWidth = Math.max(maxRowWidth, cursorX - gap);
    const totalDepth = cursorZ + rowDepth;

    return {
        rects,
        width: Math.max(0, maxRowWidth),
        depth: Math.max(0, totalDepth),
    };
}

export function isHexagonalViolation(
    sourceRing: CubeRingInfo | undefined,
    targetRing: CubeRingInfo | undefined,
): boolean {
    if (!sourceRing || !targetRing) {
        return false;
    }
    // Unclassified classes are drawn in ring 0 but are not evaluated.
    if (sourceRing.role === "UNKNOWN" || targetRing.role === "UNKNOWN") {
        return false;
    }
    // Dependency rule: target depends on source.
    // Ring 3 (Adapters): may depend on any ring.
    if (targetRing.ringIndex === 3) {
        return false;
    }
    // Ring 2 (Ports): may depend on Domain (0), Application (1), or Ports (2), NOT Adapters (3).
    if (targetRing.ringIndex === 2) {
        return sourceRing.ringIndex === 3;
    }
    // Ring 1 (Application): may depend on Domain (0), Application (1), or Ports (2), NOT Adapters (3).
    if (targetRing.ringIndex === 1) {
        return sourceRing.ringIndex === 3;
    }
    // Ring 0 (Domain): may depend on Domain (0), Outbound/generic Ports, or Inbound Ports declared in Domain, NOT other Inbound Ports, Application (1), or Adapters (3).
    if (sourceRing.ringIndex === 0) {
        return false;
    }
    if (
        sourceRing.ringIndex === 2 &&
        (sourceRing.role !== "INBOUND_PORT" || sourceRing.explicitLayer === "DOMAIN")
    ) {
        return false;
    }
    return true;
}

/**
 * Dependency rule: target depends on source.
 * In layered architecture (0: Controllers, 1: Services, 2: Repositories, 3: Entities & Documents),
 * a reverse dependency occurs when a lower tier (larger index) depends on a higher tier (smaller index).
 * Other Classes and Test Classes have tierIndex === null and are neutral.
 */
export function isLayerViolation(
    sourceLayer: CubeLayerInfo | undefined,
    targetLayer: CubeLayerInfo | undefined,
): boolean {
    if (!sourceLayer || !targetLayer) {
        return false;
    }
    if (sourceLayer.tierIndex === null || targetLayer.tierIndex === null) {
        return false;
    }
    return targetLayer.tierIndex > sourceLayer.tierIndex;
}

export function shouldShowDependencyEdge(
    sourceCube: CompUnitVisual,
    targetCube: CompUnitVisual | undefined,
): boolean {
    if (!targetCube) return false;
    if (sourceCube.isTest || targetCube.isTest) return false;
    const sourceLayer = sourceCube.data.classInstance?.layerAnnotation;
    const targetLayer = targetCube.data.classInstance?.layerAnnotation;
    return (
        sourceLayer !== LayerAnnotation.TESTING &&
        targetLayer !== LayerAnnotation.TESTING
    );
}

export function buildDependencyEdges(
    cubes: CompUnitVisual[],
    classPosMap: Record<string, [number, number, number]>,
): DependencyEdge[] {
    const cubeById = new Map<string, CompUnitVisual>();
    for (const cube of cubes) {
        cubeById.set(cube.id, cube);
    }

    const result: DependencyEdge[] = [];
    const seen = new Set<string>();

    const addEdge = (sourceCube: CompUnitVisual, targetCube: CompUnitVisual) => {
        if (sourceCube.id === targetCube.id) return;
        if (!shouldShowDependencyEdge(sourceCube, targetCube)) return;
        const from = classPosMap[sourceCube.id];
        const to = classPosMap[targetCube.id];
        if (!from || !to) return;
        const key = `${sourceCube.id}->${targetCube.id}`;
        if (seen.has(key)) return;
        seen.add(key);
        result.push({
            key,
            source: sourceCube.id,
            target: targetCube.id,
            sourceLabel: sourceCube.displayName,
            targetLabel: targetCube.displayName,
            from,
            to,
        });
    };

    for (const cube of cubes) {
        const deps = cube.data.classInstance?.classDependencies ?? [];
        for (const depId of deps) {
            const depCube = cubeById.get(depId);
            if (depCube) {
                addEdge(depCube, cube);
            }
        }

        const dependents = cube.data.classInstance?.dependentClasses ?? [];
        for (const dependentId of dependents) {
            const dependentCube = cubeById.get(dependentId);
            if (dependentCube) {
                addEdge(cube, dependentCube);
            }
        }
    }

    return result;
}

export function getCubeSize(unit: ProcessedClassInstance): [number, number, number] {
    const loc = unit.classInstance?.linesOfCode ?? 1;
    const size =
        MIN_SIZE +
        ((Math.min(Math.max(loc, MIN_LOC), MAX_LOC) - MIN_LOC) / (MAX_LOC - MIN_LOC)) *
            (MAX_SIZE - MIN_SIZE);
    return [size, size, size];
}

export function getRawDisplayName(unit: ProcessedClassInstance, groupKey: string, index: number): string {
    const className = unit.classInstance?.name?.trim() ?? "";
    if (
        !className &&
        groupKey === "repositories" &&
        (unit.classInstance?.implementedInterfaces?.length ?? 0) > 0
    ) {
        return unit.classInstance.implementedInterfaces[0];
    }
    if (className) {
        return className;
    }
    return `Unnamed-${groupKey}-${index}`;
}

export function getShortPackageSuffix(packageName?: string): string {
    const trimmed = packageName?.trim();
    if (!trimmed || trimmed === "default") {
        return "";
    }
    const lastDot = trimmed.lastIndexOf(".");
    return lastDot >= 0 ? trimmed.substring(lastDot + 1) : trimmed;
}

export function getAllUnits(projectData: ProjectAnalysisDTO): ProcessedClassInstance[] {
    return [
        ...(projectData.controllers || []),
        ...(projectData.services || []),
        ...(projectData.repositories || []),
        ...(projectData.entities || []),
        ...(projectData.documents || []),
        ...(projectData.otherClasses || []),
        ...(projectData.testClasses || []),
    ];
}

export function isTestUnit(
    unit: ProcessedClassInstance,
    testUnitSet: Set<ProcessedClassInstance>,
): boolean {
    return (
        testUnitSet.has(unit) ||
        unit.classInstance?.layerAnnotation === LayerAnnotation.TESTING
    );
}

export function allocateUniqueId(baseId: string, usedIds: Set<string>): string {
    if (!usedIds.has(baseId)) {
        usedIds.add(baseId);
        return baseId;
    }
    let suffix = 2;
    while (usedIds.has(`${baseId}#${suffix}`)) {
        suffix++;
    }
    const unique = `${baseId}#${suffix}`;
    usedIds.add(unique);
    return unique;
}

export function extractPackageName(unit: ProcessedClassInstance): string {
    const rawPkg = unit.classInstance?.packageName;
    if (rawPkg != null) {
        const trimmed = rawPkg.trim();
        if (trimmed === "default" || trimmed === "") {
            return "";
        }
        return trimmed;
    }
    const qn = unit.classInstance?.qualifiedName?.trim();
    if (qn && qn.includes(".")) {
        return qn.substring(0, qn.lastIndexOf("."));
    }
    return "";
}

export function findCommonPackagePrefix(packages: string[]): string[] {
    const splitPackages = packages
        .filter((pkg) => pkg.length > 0)
        .map((pkg) => pkg.split("."));
    if (splitPackages.length === 0) {
        return [];
    }
    let common = splitPackages[0];
    for (let i = 1; i < splitPackages.length; i++) {
        const current = splitPackages[i];
        const maxLen = Math.min(common.length, current.length);
        let matched = 0;
        while (matched < maxLen && common[matched] === current[matched]) {
            matched++;
        }
        common = common.slice(0, matched);
        if (common.length === 0) {
            break;
        }
    }
    return common;
}

export interface ModulePrefixInfo {
    basePrefix: string[];
    effectivePrefix: string[];
    internalFirstSegments: Set<string>;
}

const LAYER_PACKAGE_NAMES = new Set([
    "domain", "application", "app", "port", "ports", "adapter", "adapters",
    "infrastructure", "infra", "model", "models", "dto", "dtos", "entity",
    "entities", "service", "services", "controller", "controllers",
    "repository", "repositories", "usecase", "usecases", "web", "rest",
    "persistence", "config", "configuration", "exception", "exceptions",
]);

/**
 * Finds the common package prefix and descends through wrapper segments (like `com.acme.modules.api`)
 * whenever a single child segment holds >= 80% of all classes globally and is not itself an architectural layer.
 */
export function findEffectiveModulePrefix(units: ProcessedClassInstance[]): ModulePrefixInfo {
    const splitPackages: string[][] = [];
    for (const unit of units) {
        const pkg = extractPackageName(unit);
        if (pkg.length > 0) {
            splitPackages.push(pkg.split("."));
        }
    }
    if (splitPackages.length === 0) {
        return { basePrefix: [], effectivePrefix: [], internalFirstSegments: new Set() };
    }

    const totalGlobal = splitPackages.length;
    const uniquePkgs = Array.from(new Set(splitPackages.map((p) => p.join("."))));
    const basePrefix = findCommonPackagePrefix(uniquePkgs);
    const effectivePrefix = [...basePrefix];

    for (let step = 0; step < 8; step++) {
        const counts = new Map<string, number>();

        for (const parts of splitPackages) {
            if (!startsWithPrefix(parts, effectivePrefix)) {
                continue;
            }
            if (parts.length > effectivePrefix.length) {
                const seg = parts[effectivePrefix.length];
                counts.set(seg, (counts.get(seg) ?? 0) + 1);
            }
        }

        if (counts.size === 0) {
            break;
        }

        let dominantSeg: string | null = null;
        let dominantCount = 0;
        for (const [seg, count] of counts.entries()) {
            if (count > dominantCount) {
                dominantSeg = seg;
                dominantCount = count;
            }
        }

        if (!dominantSeg || dominantCount / totalGlobal < 0.8) {
            break;
        }
        if (LAYER_PACKAGE_NAMES.has(dominantSeg.toLowerCase())) {
            break;
        }

        const nextPrefix = [...effectivePrefix, dominantSeg];
        let deeperCount = 0;
        for (const parts of splitPackages) {
            if (startsWithPrefix(parts, nextPrefix) && parts.length > nextPrefix.length) {
                deeperCount++;
            }
        }
        if (deeperCount / totalGlobal < 0.8) {
            break;
        }

        effectivePrefix.push(dominantSeg);
    }

    const internalFirstSegments = new Set<string>();
    for (const parts of splitPackages) {
        if (startsWithPrefix(parts, effectivePrefix) && parts.length > effectivePrefix.length) {
            internalFirstSegments.add(parts[effectivePrefix.length]);
        }
    }

    return { basePrefix, effectivePrefix, internalFirstSegments };
}

function startsWithPrefix(parts: string[], prefix: string[]): boolean {
    if (parts.length < prefix.length) {
        return false;
    }
    for (let i = 0; i < prefix.length; i++) {
        if (parts[i] !== prefix[i]) {
            return false;
        }
    }
    return true;
}

/**
 * Extracts relative module path segments for a unit given the resolved effective prefix.
 */
export function extractRelativeModuleSegments(
    unit: ProcessedClassInstance,
    prefixInfo: ModulePrefixInfo,
): string[] {
    const pkg = extractPackageName(unit);
    if (!pkg) {
        return ["(default)"];
    }
    const parts = pkg.split(".");
    if (startsWithPrefix(parts, prefixInfo.effectivePrefix)) {
        const rest = parts.slice(prefixInfo.effectivePrefix.length);
        return rest.length > 0 ? rest : ["(root)"];
    }
    if (startsWithPrefix(parts, prefixInfo.basePrefix)) {
        const rest = parts.slice(prefixInfo.basePrefix.length);
        if (rest.length === 0) {
            return ["(root)"];
        }
        if (prefixInfo.internalFirstSegments.has(rest[0])) {
            return [`${rest[0]} (external)`, ...rest.slice(1)];
        }
        return rest;
    }
    if (parts.length > 0 && prefixInfo.internalFirstSegments.has(parts[0])) {
        return [`${parts[0]} (external)`, ...parts.slice(1)];
    }
    return parts.length > 0 ? parts : ["(root)"];
}

export function extractTopModuleKey(
    unit: ProcessedClassInstance,
    prefixInfo: ModulePrefixInfo,
): string {
    const rel = extractRelativeModuleSegments(unit, prefixInfo);
    return rel[0] || "(root)";
}

export interface ModuleScopeResult {
    prefixInfo: ModulePrefixInfo;
    availableModules: ModuleOption[];
    activeModuleFilter: string | null;
    scopedUnits: ProcessedClassInstance[];
}

export function resolveModuleScope(
    allUnits: ProcessedClassInstance[],
    testUnitSet: Set<ProcessedClassInstance>,
    moduleFilter?: string | null,
): ModuleScopeResult {
    const allNonTestUnits = allUnits.filter((u) => !isTestUnit(u, testUnitSet));
    const prefixInfo = findEffectiveModulePrefix(allNonTestUnits);

    const moduleCounts = new Map<string, number>();
    for (const unit of allNonTestUnits) {
        const mod = extractTopModuleKey(unit, prefixInfo);
        moduleCounts.set(mod, (moduleCounts.get(mod) ?? 0) + 1);
    }

    const availableModules: ModuleOption[] = Array.from(moduleCounts.entries())
        .map(([key, count]) => ({ key, label: key, count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    const activeModuleFilter =
        moduleFilter && moduleCounts.has(moduleFilter) ? moduleFilter : null;

    const scopedUnits = activeModuleFilter
        ? allUnits.filter((u) => extractTopModuleKey(u, prefixInfo) === activeModuleFilter)
        : allUnits;

    return {
        prefixInfo,
        availableModules: availableModules.length >= 2 ? availableModules : [],
        activeModuleFilter,
        scopedUnits,
    };
}

/**
 * The backend is the source of truth for roles, including `UNKNOWN`. The package heuristic below is
 * only a legacy path for analyses saved before the backend sent roles; do not add new rules to it.
 */
export function inferHexagonalRole(
    unit: ProcessedClassInstance,
    forceTesting = false,
): HexagonalRole {
    if (forceTesting) {
        return "TESTING";
    }
    const cls = unit.classInstance;
    if (!cls) return "UNKNOWN";
    if (cls.layerAnnotation === LayerAnnotation.TESTING) {
        return "TESTING";
    }

    const backendRole = unit.classAnalysisInstance?.architecturalSignals?.hexagonalRole;
    if (backendRole) {
        return backendRole;
    }

    const layer = cls.layerAnnotation;
    if (layer === LayerAnnotation.CONTROLLER) return "DRIVING_ADAPTER";
    if (
        layer === LayerAnnotation.REPOSITORY ||
        layer === LayerAnnotation.ENTITY ||
        layer === LayerAnnotation.DOCUMENT
    ) {
        return "DRIVEN_ADAPTER";
    }

    const segments = new Set(
        extractPackageName(unit)
            .toLowerCase()
            .split(".")
            .filter(Boolean),
    );
    const name = cls.name ?? "";
    const inAdapterPkg =
        segments.has("adapter") ||
        segments.has("adapters") ||
        segments.has("infrastructure") ||
        segments.has("infra");
    const hasExplicitPortPkg = segments.has("port") || segments.has("ports") || segments.has("spi");

    if (
        cls.javaFileType === JavaFileType.INTERFACE &&
        (hasExplicitPortPkg ||
            (!inAdapterPkg &&
                (name.endsWith("Port") ||
                    name.endsWith("UseCase") ||
                    name.endsWith("Gateway") ||
                    (name.endsWith("Repository") &&
                        (segments.has("domain") || segments.has("application"))))))
    ) {
        if (segments.has("in") || segments.has("inbound") || segments.has("input")) return "INBOUND_PORT";
        if (segments.has("out") || segments.has("outbound") || segments.has("output")) return "OUTBOUND_PORT";
        return "PORT";
    }

    if (
        (inAdapterPkg && segments.has("out")) ||
        segments.has("outbound") ||
        segments.has("driven") ||
        segments.has("client") ||
        segments.has("clients") ||
        segments.has("persistence") ||
        segments.has("repository") ||
        segments.has("repositories") ||
        segments.has("config") ||
        segments.has("configuration")
    ) {
        return "DRIVEN_ADAPTER";
    }
    if (
        (inAdapterPkg && segments.has("in")) ||
        segments.has("inbound") ||
        segments.has("driving") ||
        segments.has("controller") ||
        segments.has("controllers") ||
        segments.has("web") ||
        segments.has("rest")
    ) {
        return "DRIVING_ADAPTER";
    }
    if (inAdapterPkg) {
        return "DRIVEN_ADAPTER";
    }
    if (
        layer === LayerAnnotation.SERVICE ||
        segments.has("application") ||
        segments.has("usecase") ||
        segments.has("usecases") ||
        segments.has("service") ||
        segments.has("services")
    ) {
        return "APPLICATION";
    }
    if (
        segments.has("domain") ||
        segments.has("model") ||
        segments.has("models") ||
        segments.has("core") ||
        segments.has("entity") ||
        segments.has("entities") ||
        segments.has("valueobject")
    ) {
        return "DOMAIN";
    }
    return "UNKNOWN";
}

export function sanitizeSizeTuple(size: [number, number, number]): [number, number, number] {
    return [
        Number.isFinite(size[0]) && size[0] > 0 ? size[0] : 1,
        Number.isFinite(size[1]) && size[1] > 0 ? size[1] : 1,
        Number.isFinite(size[2]) && size[2] > 0 ? size[2] : 1,
    ];
}

export function computeSceneBounds(
    cubes: CompUnitVisual[],
    rings: ConcentricRingSpec[],
    floors: LayerFloorSpec[],
    platforms: DistrictPlatformSpec[] = [],
): SceneBounds {
    if (cubes.length === 0 && rings.length === 0 && floors.length === 0 && platforms.length === 0) {
        return { centerX: 0, centerY: 0, centerZ: 0, width: 20, height: 15, depth: 15, minY: 0, maxZ: 0 };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const cube of cubes) {
        const halfX = cube.size[0] / 2;
        const halfY = cube.size[1] / 2;
        const halfZ = cube.size[2] / 2;
        minX = Math.min(minX, cube.position[0] - halfX);
        maxX = Math.max(maxX, cube.position[0] + halfX);
        minY = Math.min(minY, cube.position[1] - halfY);
        maxY = Math.max(maxY, cube.position[1] + halfY);
        minZ = Math.min(minZ, cube.position[2] - halfZ);
        maxZ = Math.max(maxZ, cube.position[2] + halfZ);
    }

    for (const ring of rings) {
        minX = Math.min(minX, -ring.outerRadius);
        maxX = Math.max(maxX, ring.outerRadius);
        minY = Math.min(minY, ring.baseY);
        maxY = Math.max(maxY, ring.topY);
        minZ = Math.min(minZ, -ring.outerRadius);
        maxZ = Math.max(maxZ, ring.outerRadius);
    }

    for (const floor of floors) {
        const halfX = floor.size[0] / 2;
        const halfY = floor.size[1] / 2;
        const halfZ = floor.size[2] / 2;
        minX = Math.min(minX, floor.position[0] - halfX);
        maxX = Math.max(maxX, floor.position[0] + halfX);
        minY = Math.min(minY, floor.position[1] - halfY);
        maxY = Math.max(maxY, floor.position[1] + halfY);
        minZ = Math.min(minZ, floor.position[2] - halfZ);
        maxZ = Math.max(maxZ, floor.position[2] + halfZ);
    }

    for (const platform of platforms) {
        const halfX = platform.size[0] / 2;
        const halfY = platform.size[1] / 2;
        const halfZ = platform.size[2] / 2;
        minX = Math.min(minX, platform.position[0] - halfX);
        maxX = Math.max(maxX, platform.position[0] + halfX);
        minY = Math.min(minY, platform.position[1] - halfY);
        maxY = Math.max(maxY, platform.position[1] + halfY);
        minZ = Math.min(minZ, platform.position[2] - halfZ);
        maxZ = Math.max(maxZ, platform.position[2] + halfZ);
    }

    return {
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2,
        centerZ: Number.isFinite(minZ) && Number.isFinite(maxZ) ? (minZ + maxZ) / 2 : 0,
        width: Math.max(12, maxX - minX + 6),
        height: Math.max(10, maxY - minY + 6),
        depth: Number.isFinite(minZ) && Number.isFinite(maxZ) ? Math.max(10, maxZ - minZ + 6) : 10,
        minY: Number.isFinite(minY) ? minY : 0,
        maxZ: Number.isFinite(maxZ) ? maxZ : 0,
    };
}

export function disambiguateDisplayNames(
    cubes: CompUnitVisual[],
    rawNameCounts: Map<string, number>,
) {
    for (const cube of cubes) {
        if ((rawNameCounts.get(cube.displayName) ?? 0) > 1) {
            const suffix = getShortPackageSuffix(cube.data.classInstance?.packageName);
            if (suffix) {
                cube.displayName = `${cube.displayName} (${suffix})`;
            }
        }
    }
}
