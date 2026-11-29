import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { HexagonalRole } from "../../../../../types/analysis/ArchitecturalSignals.ts";
import { LayerAnnotation } from "../../../../../types/class/LayerAnnotation.ts";
import { JavaFileType } from "../../../../../types/class/JavaFileType.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";
import type {
    ConcentricRingSpec,
    CubeRingInfo,
    DependencyEdge,
    DistrictPlatformSpec,
    LayoutBox,
    RowGroup,
    SceneBounds,
    SceneLayoutResult,
} from "./types.ts";

export const GAP = 2;
export const SUB_ROW_GAP = 1.6;
export const MAX_CUBES_PER_ROW = 16;
export const MIN_SIZE = 1;
export const MAX_SIZE = 3;
export const DEFORMATION_FACTOR = 0.4;
export const MIN_LOC = 1;
export const MAX_LOC = 500;
export const MIN_BOX_WIDTH = 10;
export const BOX_DEPTH = 2;
export const BOX_MARGIN = 1;
export const BOX_VERTICAL_MARGIN = 1;
export const VERTICAL_GAP = 2;

export function isHexagonalViolation(
    sourceRing: CubeRingInfo | undefined,
    targetRing: CubeRingInfo | undefined,
): boolean {
    if (!sourceRing || !targetRing) {
        return false;
    }
    // Dependency rule: target depends on source.
    // Ring 3 (Adapters): may depend on any ring.
    if (targetRing.ringIndex === 3) {
        return false;
    }
    // Ring 2 (Ports): part of the Application boundary; may depend on Domain (0),
    // Application types (1, e.g. Command/Query/Response DTOs), or other Ports (2), NOT Adapters (3).
    if (targetRing.ringIndex === 2) {
        return sourceRing.ringIndex === 3;
    }
    // Ring 1 (Application): may depend on Domain (0), Application (1), or Ports (2), NOT Adapters (3).
    if (targetRing.ringIndex === 1) {
        return sourceRing.ringIndex === 3;
    }
    // Ring 0 (Domain): may depend on Domain (0) or Outbound/generic Ports, NOT Inbound Ports, Application (1), or Adapters (3).
    if (sourceRing.ringIndex === 0) {
        return false;
    }
    if (sourceRing.ringIndex === 2 && sourceRing.role !== "INBOUND_PORT") {
        return false;
    }
    return true;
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

    // Descend through majority wrapper chains (up to 8 levels to handle deep groupId + wrapper combos)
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
        // Do not descend into an architectural layer package (e.g. mono-module project with 85% classes in `model`)
        if (LAYER_PACKAGE_NAMES.has(dominantSeg.toLowerCase())) {
            break;
        }

        // Only descend if there are deeper segments underneath dominantSeg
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
 * Disambiguates external sibling packages if they collide with a module name inside the wrapper.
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
    if (backendRole && backendRole !== "UNKNOWN") {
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
    return "DOMAIN";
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
    boxes: LayoutBox[],
    platforms: DistrictPlatformSpec[] = [],
): SceneBounds {
    if (cubes.length === 0 && rings.length === 0 && boxes.length === 0 && platforms.length === 0) {
        return { centerX: 0, centerY: 0, centerZ: 0, width: 20, height: 15, depth: 15, maxZ: 0 };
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
        minY = Math.min(minY, -ring.outerRadius);
        maxY = Math.max(maxY, ring.outerRadius);
        minZ = Math.min(minZ, ring.z);
        maxZ = Math.max(maxZ, ring.z);
    }

    for (const box of boxes) {
        const halfX = box.boxSize[0] / 2;
        const halfY = box.boxSize[1] / 2;
        const halfZ = box.boxSize[2] / 2;
        minX = Math.min(minX, box.boxPos[0] - halfX);
        maxX = Math.max(maxX, box.boxPos[0] + halfX);
        minY = Math.min(minY, box.boxPos[1] - halfY);
        maxY = Math.max(maxY, box.boxPos[1] + halfY);
        minZ = Math.min(minZ, box.boxPos[2] - halfZ);
        maxZ = Math.max(maxZ, box.boxPos[2] + halfZ);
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

function centerRowUnits(units: ProcessedClassInstance[]): ProcessedClassInstance[] {
    const sorted = [...units].sort(
        (a, b) => (b.classInstance?.linesOfCode ?? 0) - (a.classInstance?.linesOfCode ?? 0),
    );
    const centered: ProcessedClassInstance[] = new Array(sorted.length);
    const midIdx = Math.floor((sorted.length - 1) / 2);
    let leftIdx = midIdx - 1;
    let rightIdx = midIdx + 1;
    centered[midIdx] = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
        if (i % 2 === 1) centered[rightIdx++] = sorted[i];
        else centered[leftIdx--] = sorted[i];
    }
    return centered;
}

function chunkIntoSubRows(units: ProcessedClassInstance[]): ProcessedClassInstance[][] {
    if (units.length <= MAX_CUBES_PER_ROW) {
        return [units];
    }
    const perRow = Math.min(
        MAX_CUBES_PER_ROW,
        Math.max(8, Math.ceil(Math.sqrt(units.length * 1.8))),
    );
    const subRows: ProcessedClassInstance[][] = [];
    for (let i = 0; i < units.length; i += perRow) {
        subRows.push(units.slice(i, i + perRow));
    }
    return subRows;
}

export function layoutWrappedGroup(
    units: ProcessedClassInstance[],
    groupKey: string,
    groupLabel: string,
    startTopY: number,
    z: number,
    rowIdx: number,
    usedIds: Set<string>,
    rawNameCounts: Map<string, number>,
    cubes: CompUnitVisual[],
    classPosMap: Record<string, [number, number, number]>,
    boxes: LayoutBox[],
    rows: CompUnitVisual[][],
): number {
    const sortedAll = [...units].sort(
        (a, b) => (b.classInstance?.linesOfCode ?? 0) - (a.classInstance?.linesOfCode ?? 0),
    );
    const subRowChunks = chunkIntoSubRows(sortedAll).map(centerRowUnits);

    const subRowMeta = subRowChunks.map((chunk) => {
        const sizes = chunk.map(getCubeSize);
        const totalCubesWidth = sizes.reduce((sum, s) => sum + s[0], 0);
        const totalGapsWidth = Math.max(0, chunk.length - 1) * GAP;
        const width = totalCubesWidth + totalGapsWidth;
        const height = Math.max(...sizes.map((s) => s[1]), MIN_SIZE);
        return { chunk, sizes, width, height };
    });

    const maxSubRowWidth = Math.max(...subRowMeta.map((m) => m.width), MIN_BOX_WIDTH);
    const totalContentHeight =
        subRowMeta.reduce((sum, m) => sum + m.height, 0) +
        Math.max(0, subRowMeta.length - 1) * SUB_ROW_GAP;
    const boxHeight = totalContentHeight + BOX_VERTICAL_MARGIN;
    const boxCenterY = startTopY - boxHeight / 2;

    boxes.push({
        rowIdx,
        boxPos: [0, boxCenterY, z],
        boxSize: sanitizeSizeTuple([maxSubRowWidth + BOX_MARGIN, boxHeight, BOX_DEPTH + BOX_MARGIN]),
        label: groupLabel,
    });

    const rowCubes: CompUnitVisual[] = [];
    let currentY = startTopY - BOX_VERTICAL_MARGIN / 2;
    let globalIdx = 0;

    for (const meta of subRowMeta) {
        const rowCenterY = currentY - meta.height / 2;
        let x = -(meta.width / 2);

        meta.chunk.forEach((unit, idx) => {
            const size = meta.sizes[idx];
            const rawDisplayName = getRawDisplayName(unit, groupKey, globalIdx++);
            const rawId = unit.classInstance?.qualifiedName?.trim() || rawDisplayName;
            const id = allocateUniqueId(rawId, usedIds);
            rawNameCounts.set(rawDisplayName, (rawNameCounts.get(rawDisplayName) ?? 0) + 1);

            const cubeInfo: CompUnitVisual = {
                id,
                data: unit,
                displayName: rawDisplayName,
                position: [x + size[0] / 2, rowCenterY, z],
                size,
                rowIdx,
            };
            cubes.push(cubeInfo);
            rowCubes.push(cubeInfo);
            classPosMap[id] = cubeInfo.position;
            x += size[0] + GAP;
        });

        currentY -= meta.height + SUB_ROW_GAP;
    }

    rows.push(rowCubes);
    return startTopY - boxHeight - VERTICAL_GAP;
}

export function layoutRowGroups(groups: RowGroup[]): SceneLayoutResult {
    const cubes: CompUnitVisual[] = [];
    const classPosMap: Record<string, [number, number, number]> = {};
    const boxes: LayoutBox[] = [];
    const rows: CompUnitVisual[][] = [];
    const rawNameCounts = new Map<string, number>();
    const usedIds = new Set<string>();

    let currentTopY = 0;
    let visibleRow = 0;

    for (const group of groups) {
        if (group.units.length === 0) continue;
        currentTopY = layoutWrappedGroup(
            group.units,
            group.key,
            group.label,
            currentTopY,
            0,
            visibleRow,
            usedIds,
            rawNameCounts,
            cubes,
            classPosMap,
            boxes,
            rows,
        );
        visibleRow++;
    }

    disambiguateDisplayNames(cubes, rawNameCounts);

    return {
        cubes,
        classPosMap,
        boxes,
        rings: [],
        platforms: [],
        ringByCubeId: {},
        rows,
        bounds: computeSceneBounds(cubes, [], boxes),
        cameraPreset: "front",
    };
}
