import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";
import type {
    DistrictPlatformSpec,
    DistrictRoadSpec,
    LayoutOptions,
    SceneLayoutResult,
} from "./types.ts";
import {
    TOP_MODULE_SWATCHES,
    allocateUniqueId,
    buildDependencyEdges,
    computeSceneBounds,
    disambiguateDisplayNames,
    extractRelativeModuleSegments,
    getAllUnits,
    getRawDisplayName,
    isTestUnit,
    packRectangles,
    resolveModuleScope,
    sanitizeSizeTuple,
} from "./shared.ts";

interface PackageNode {
    name: string;
    fullPath: string;
    children: Map<string, PackageNode>;
    units: ProcessedClassInstance[];
}

interface MeasuredNode {
    node: PackageNode;
    depthLevel: number;
    width: number;
    depth: number;
    childLayouts: { measured: MeasuredNode; x: number; z: number }[];
    directBlock: {
        x: number;
        z: number;
        width: number;
        depth: number;
        buildings: {
            unit: ProcessedClassInstance;
            size: [number, number, number];
            localX: number;
            localZ: number;
        }[];
    } | null;
    totalUnits: number;
}

const BUILDING_GAP = 0.9;
const DISTRICT_GAP = 1.6;
const TOP_DISTRICT_GAP = 3.4;
const DISTRICT_PADDING = 1.35;
const FRONT_LABEL_STRIP = 1.35;
const PLATFORM_THICKNESS = 0.45;
const MAX_PLATFORM_DEPTH = 3;
const ROAD_Y = 0.04;

const DISTRICT_COLORS = [
    "#cbd5e1", // depth 0: top-level module
    "#94a3b8", // depth 1: submodule
    "#64748b", // depth 2: subpackage
];

function getBuildingSize(unit: ProcessedClassInstance): [number, number, number] {
    const loc = Math.max(1, unit.classInstance?.linesOfCode ?? 1);
    const methods =
        unit.classAnalysisInstance?.programMetrics?.numberOfMethods ??
        unit.classInstance?.methods?.length ??
        0;

    // Footprint reflects method count (1.1..2.6); height reflects LOC (1.0..11.5)
    const footprint = Math.min(2.6, 1.1 + Math.sqrt(Math.max(0, methods)) * 0.32);
    const height = Math.min(11.5, 0.9 + Math.pow(loc, 0.56) * 0.38);
    return [footprint, height, footprint];
}

function insertIntoTree(
    root: PackageNode,
    segments: string[],
    unit: ProcessedClassInstance,
) {
    let current = root;
    for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        let child = current.children.get(seg);
        if (!child) {
            const path = current.fullPath ? `${current.fullPath}.${seg}` : seg;
            child = { name: seg, fullPath: path, children: new Map(), units: [] };
            current.children.set(seg, child);
        }
        current = child;
    }
    current.units.push(unit);
}

function collectSubtreeUnits(node: PackageNode, out: ProcessedClassInstance[]) {
    out.push(...node.units);
    for (const child of node.children.values()) {
        collectSubtreeUnits(child, out);
    }
}

function clampTreeDepth(node: PackageNode, currentDepth: number): PackageNode {
    if (currentDepth >= MAX_PLATFORM_DEPTH - 1) {
        const mergedUnits: ProcessedClassInstance[] = [];
        collectSubtreeUnits(node, mergedUnits);
        return {
            ...node,
            children: new Map(),
            units: mergedUnits,
        };
    }
    const clampedChildren = new Map<string, PackageNode>();
    for (const [key, child] of node.children.entries()) {
        clampedChildren.set(key, clampTreeDepth(child, currentDepth + 1));
    }
    return { ...node, children: clampedChildren };
}

function compactTree(node: PackageNode): PackageNode {
    const compactedChildren = new Map<string, PackageNode>();
    for (const child of node.children.values()) {
        let current = compactTree(child);
        while (current.units.length === 0 && current.children.size === 1) {
            const onlyChild = current.children.values().next().value as PackageNode;
            current = {
                name: `${current.name}.${onlyChild.name}`,
                fullPath: onlyChild.fullPath,
                children: onlyChild.children,
                units: onlyChild.units,
            };
        }
        compactedChildren.set(current.name, current);
    }
    return { ...node, children: compactedChildren };
}

function layoutDirectBuildings(units: ProcessedClassInstance[]): MeasuredNode["directBlock"] {
    if (units.length === 0) {
        return null;
    }

    const sorted = [...units].sort(
        (a, b) => (b.classInstance?.linesOfCode ?? 0) - (a.classInstance?.linesOfCode ?? 0),
    );
    const cols = Math.ceil(Math.sqrt(sorted.length));
    const sizes = sorted.map(getBuildingSize);

    const colWidths = new Array<number>(cols).fill(0);
    const rowCount = Math.ceil(sorted.length / cols);
    const rowDepths = new Array<number>(rowCount).fill(0);

    sorted.forEach((_, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        colWidths[col] = Math.max(colWidths[col], sizes[idx][0]);
        rowDepths[row] = Math.max(rowDepths[row], sizes[idx][2]);
    });

    const colOffsets: number[] = [];
    let accX = 0;
    for (let c = 0; c < cols; c++) {
        colOffsets.push(accX);
        accX += colWidths[c] + BUILDING_GAP;
    }
    const rowOffsets: number[] = [];
    let accZ = 0;
    for (let r = 0; r < rowCount; r++) {
        rowOffsets.push(accZ);
        accZ += rowDepths[r] + BUILDING_GAP;
    }

    const buildings = sorted.map((unit, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const size = sizes[idx];
        return {
            unit,
            size,
            localX: colOffsets[col] + colWidths[col] / 2,
            localZ: rowOffsets[row] + rowDepths[row] / 2,
        };
    });

    const totalWidth = Math.max(0, accX - BUILDING_GAP);
    const totalDepth = Math.max(0, accZ - BUILDING_GAP);

    return {
        x: 0,
        z: 0,
        width: totalWidth,
        depth: totalDepth,
        buildings,
    };
}

function measureNode(node: PackageNode, depthLevel: number): MeasuredNode {
    const measuredChildren: MeasuredNode[] = [];
    let totalUnits = node.units.length;

    for (const child of node.children.values()) {
        const measured = measureNode(child, depthLevel + 1);
        if (measured.totalUnits > 0) {
            measuredChildren.push(measured);
            totalUnits += measured.totalUnits;
        }
    }

    const directBlock = layoutDirectBuildings(node.units);

    const packInputs: { id: string; width: number; depth: number }[] = measuredChildren.map(
        (child, idx) => ({
            id: `child-${idx}`,
            width: child.width,
            depth: child.depth,
        }),
    );

    if (directBlock) {
        packInputs.push({
            id: "direct",
            width: directBlock.width,
            depth: directBlock.depth,
        });
    }

    const gap = depthLevel === -1 ? TOP_DISTRICT_GAP : DISTRICT_GAP;
    const packed = packRectangles(packInputs, gap);
    const rectById = new Map(packed.rects.map((r) => [r.id, r]));

    const childLayouts = measuredChildren.map((measured, idx) => {
        const rect = rectById.get(`child-${idx}`)!;
        return { measured, x: rect.x, z: rect.z };
    });

    if (directBlock) {
        const rect = rectById.get("direct")!;
        directBlock.x = rect.x;
        directBlock.z = rect.z;
    }

    const padding = depthLevel === 0 ? DISTRICT_PADDING * 1.15 : DISTRICT_PADDING;
    const labelStrip = depthLevel >= 0 ? FRONT_LABEL_STRIP : FRONT_LABEL_STRIP * 1.1;
    return {
        node,
        depthLevel,
        width: packed.width + padding * 2,
        depth: packed.depth + padding * 2 + labelStrip,
        childLayouts,
        directBlock,
        totalUnits,
    };
}

/**
 * Computes an orthogonal Manhattan polyline on the ground plane (y = ROAD_Y) connecting the
 * facing borders of two top-level district platforms through the inter-district corridor.
 */
function buildOrthogonalRoadPoints(
    a: DistrictPlatformSpec,
    b: DistrictPlatformSpec,
    laneOffset: number,
): [number, number, number][] {
    const ax = a.position[0];
    const az = a.position[2];
    const ahw = a.size[0] / 2;
    const ahd = a.size[2] / 2;

    const bx = b.position[0];
    const bz = b.position[2];
    const bhw = b.size[0] / 2;
    const bhd = b.size[2] / 2;

    const dx = bx - ax;
    const dz = bz - az;

    if (Math.abs(dx) >= Math.abs(dz)) {
        const dirX = dx >= 0 ? 1 : -1;
        const startX = ax + dirX * ahw;
        const endX = bx - dirX * bhw;
        const startZ = az + laneOffset;
        const endZ = bz + laneOffset;
        const midX = (startX + endX) / 2 + laneOffset * 0.6;

        if (Math.abs(startZ - endZ) < 0.2) {
            return [
                [startX, ROAD_Y, startZ],
                [endX, ROAD_Y, endZ],
            ];
        }
        return [
            [startX, ROAD_Y, startZ],
            [midX, ROAD_Y, startZ],
            [midX, ROAD_Y, endZ],
            [endX, ROAD_Y, endZ],
        ];
    }

    const dirZ = dz >= 0 ? 1 : -1;
    const startZ = az + dirZ * ahd;
    const endZ = bz - dirZ * bhd;
    const startX = ax + laneOffset;
    const endX = bx + laneOffset;
    const midZ = (startZ + endZ) / 2 + laneOffset * 0.6;

    if (Math.abs(startX - endX) < 0.2) {
        return [
            [startX, ROAD_Y, startZ],
            [endX, ROAD_Y, endZ],
        ];
    }
    return [
        [startX, ROAD_Y, startZ],
        [startX, ROAD_Y, midZ],
        [endX, ROAD_Y, midZ],
        [endX, ROAD_Y, endZ],
    ];
}

function buildDistrictRoads(
    cubes: CompUnitVisual[],
    classPosMap: Record<string, [number, number, number]>,
    topDistrictByCubeId: Map<string, DistrictPlatformSpec>,
): DistrictRoadSpec[] {
    const edges = buildDependencyEdges(cubes, classPosMap);
    const pairStats = new Map<
        string,
        {
            a: DistrictPlatformSpec;
            b: DistrictPlatformSpec;
            forwardCount: number;
            backwardCount: number;
        }
    >();

    for (const edge of edges) {
        const srcDistrict = topDistrictByCubeId.get(edge.source);
        const tgtDistrict = topDistrictByCubeId.get(edge.target);
        if (!srcDistrict || !tgtDistrict || srcDistrict.id === tgtDistrict.id) {
            continue;
        }
        const ordered = srcDistrict.id < tgtDistrict.id;
        const a = ordered ? srcDistrict : tgtDistrict;
        const b = ordered ? tgtDistrict : srcDistrict;
        const pairKey = `${a.id}::${b.id}`;
        let entry = pairStats.get(pairKey);
        if (!entry) {
            entry = { a, b, forwardCount: 0, backwardCount: 0 };
            pairStats.set(pairKey, entry);
        }
        // edge.target depends on edge.source
        if (ordered) {
            entry.backwardCount++;
        } else {
            entry.forwardCount++;
        }
    }

    const sortedPairs = Array.from(pairStats.values()).sort(
        (x, y) => y.forwardCount + y.backwardCount - (x.forwardCount + x.backwardCount),
    );

    return sortedPairs.map((entry, idx) => {
        const totalCount = entry.forwardCount + entry.backwardCount;
        const laneIndex = (idx % 5) - 2;
        const laneOffset = laneIndex * 0.45;
        const width = Math.min(1.4, 0.34 + Math.log2(totalCount + 1) * 0.22);
        return {
            id: `road-${entry.a.id}-${entry.b.id}`,
            fromDistrictId: entry.a.id,
            toDistrictId: entry.b.id,
            fromLabel: entry.a.label,
            toLabel: entry.b.label,
            forwardCount: entry.forwardCount,
            backwardCount: entry.backwardCount,
            totalCount,
            width,
            points: buildOrthogonalRoadPoints(entry.a, entry.b, laneOffset),
        };
    });
}

export function computeCodeCityLayout(
    projectData: ProjectAnalysisDTO,
    options?: LayoutOptions,
): SceneLayoutResult {
    const testUnitSet = new Set(projectData.testClasses || []);
    const allUnits = getAllUnits(projectData);
    const { prefixInfo, availableModules, activeModuleFilter, scopedUnits } = resolveModuleScope(
        allUnits,
        testUnitSet,
        options?.moduleFilter,
    );

    const nonTestUnits = scopedUnits.filter((u) => !isTestUnit(u, testUnitSet));
    const testUnits = scopedUnits.filter((u) => isTestUnit(u, testUnitSet));

    const root: PackageNode = {
        name: activeModuleFilter || projectData.projectName || "project",
        fullPath: "",
        children: new Map(),
        units: [],
    };

    for (const unit of nonTestUnits) {
        const relSegments = extractRelativeModuleSegments(unit, prefixInfo);
        const segments =
            activeModuleFilter && relSegments.length > 1 ? relSegments.slice(1) : relSegments;
        insertIntoTree(root, segments, unit);
    }

    if (testUnits.length > 0) {
        for (const unit of testUnits) {
            const relSegments = extractRelativeModuleSegments(unit, prefixInfo);
            insertIntoTree(root, ["tests", ...relSegments.slice(0, 1)], unit);
        }
    }

    const compactedRoot = clampTreeDepth(compactTree(root), -1);
    const measuredRoot = measureNode(compactedRoot, -1);

    const cubes: CompUnitVisual[] = [];
    const classPosMap: Record<string, [number, number, number]> = {};
    const platforms: DistrictPlatformSpec[] = [];
    const rows: CompUnitVisual[][] = [];
    const rawNameCounts = new Map<string, number>();
    const usedIds = new Set<string>();
    const legendLabels: { key?: string; label: string; color?: string }[] = [];
    const topDistrictByCubeId = new Map<string, DistrictPlatformSpec>();

    const rootOffsetX = -measuredRoot.width / 2;
    const rootOffsetZ = -measuredRoot.depth / 2;

    const projectLabel = activeModuleFilter
        ? `${projectData.projectName || "Project"} / ${activeModuleFilter}`
        : projectData.projectName || "Project";

    const emitMeasured = (
        measured: MeasuredNode,
        originX: number,
        originZ: number,
        baseY: number,
        rowIdx: number,
        parentBreadcrumb: string[],
        topColor?: string,
        currentTopDistrict?: DistrictPlatformSpec,
    ) => {
        const isDistrict = measured.depthLevel >= 0;
        const padding = measured.depthLevel === 0 ? DISTRICT_PADDING * 1.15 : DISTRICT_PADDING;
        const nextBaseY = isDistrict ? baseY + PLATFORM_THICKNESS : baseY;
        const currentBreadcrumb = isDistrict
            ? [...parentBreadcrumb, measured.node.name]
            : parentBreadcrumb;

        let activeTopDistrict = currentTopDistrict;

        if (isDistrict) {
            const color =
                measured.depthLevel === 0 && topColor
                    ? topColor
                    : DISTRICT_COLORS[Math.min(measured.depthLevel, DISTRICT_COLORS.length - 1)];
            const platformSpec: DistrictPlatformSpec = {
                id: `district-${measured.node.fullPath || measured.node.name}-${platforms.length}`,
                label: measured.node.name,
                breadcrumb: currentBreadcrumb,
                classCount: measured.totalUnits,
                depth: measured.depthLevel,
                position: [
                    originX + measured.width / 2,
                    baseY + PLATFORM_THICKNESS / 2,
                    originZ + measured.depth / 2,
                ],
                size: sanitizeSizeTuple([measured.width, PLATFORM_THICKNESS, measured.depth]),
                color,
            };
            platforms.push(platformSpec);
            if (measured.depthLevel === 0) {
                activeTopDistrict = platformSpec;
            }
        }

        const contentOriginX = originX + padding;
        const contentOriginZ = originZ + padding;

        if (measured.directBlock) {
            const blockOriginX = contentOriginX + measured.directBlock.x;
            const blockOriginZ = contentOriginZ + measured.directBlock.z;
            if (!rows[rowIdx]) {
                rows[rowIdx] = [];
            }

            measured.directBlock.buildings.forEach((building, idx) => {
                const rawDisplayName = getRawDisplayName(
                    building.unit,
                    measured.node.name,
                    idx,
                );
                const rawId = building.unit.classInstance?.qualifiedName?.trim() || rawDisplayName;
                const id = allocateUniqueId(rawId, usedIds);
                rawNameCounts.set(rawDisplayName, (rawNameCounts.get(rawDisplayName) ?? 0) + 1);

                const position: [number, number, number] = [
                    blockOriginX + building.localX,
                    nextBaseY + building.size[1] / 2,
                    blockOriginZ + building.localZ,
                ];
                const cubeInfo: CompUnitVisual = {
                    id,
                    data: building.unit,
                    displayName: rawDisplayName,
                    position,
                    size: building.size,
                    rowIdx,
                };
                cubes.push(cubeInfo);
                rows[rowIdx].push(cubeInfo);
                classPosMap[id] = position;
                if (activeTopDistrict) {
                    topDistrictByCubeId.set(id, activeTopDistrict);
                }
            });
        }

        measured.childLayouts.forEach(({ measured: child, x, z }, childIdx) => {
            const isTopDistrict = measured.depthLevel === -1;
            const assignedRowIdx = isTopDistrict ? childIdx : rowIdx;
            const districtAccent = isTopDistrict
                ? TOP_MODULE_SWATCHES[childIdx % TOP_MODULE_SWATCHES.length]
                : topColor;

            if (isTopDistrict) {
                legendLabels.push({
                    label: `${child.node.name} (${child.totalUnits})`,
                    color: districtAccent,
                });
            }

            emitMeasured(
                child,
                contentOriginX + x,
                contentOriginZ + z,
                nextBaseY,
                assignedRowIdx,
                currentBreadcrumb,
                districtAccent,
                activeTopDistrict,
            );
        });
    };

    platforms.push({
        id: "city-base",
        label: projectLabel,
        breadcrumb: [projectLabel],
        classCount: measuredRoot.totalUnits,
        depth: -1,
        position: [0, -PLATFORM_THICKNESS / 2, 0],
        size: sanitizeSizeTuple([measuredRoot.width, PLATFORM_THICKNESS, measuredRoot.depth]),
        color: "#e2e8f0",
    });

    emitMeasured(
        measuredRoot,
        rootOffsetX,
        rootOffsetZ,
        0,
        0,
        [projectLabel],
    );

    const compactRows = rows.filter((r) => Array.isArray(r) && r.length > 0);
    compactRows.forEach((rowCubes, idx) => {
        for (const cube of rowCubes) {
            cube.rowIdx = idx;
        }
    });

    disambiguateDisplayNames(cubes, rawNameCounts);

    const districtRoads = buildDistrictRoads(cubes, classPosMap, topDistrictByCubeId);

    return {
        cubes,
        classPosMap,
        floors: [],
        rings: [],
        platforms,
        districtRoads,
        availableModules,
        ringByCubeId: {},
        layerByCubeId: {},
        rows: compactRows,
        bounds: computeSceneBounds(cubes, [], [], platforms),
        cameraPreset: "isometric",
        legendLabels,
    };
}
