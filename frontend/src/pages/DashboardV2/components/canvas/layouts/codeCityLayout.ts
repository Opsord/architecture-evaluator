import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";
import type { DistrictPlatformSpec, SceneLayoutResult } from "./types.ts";
import {
    allocateUniqueId,
    computeSceneBounds,
    disambiguateDisplayNames,
    extractRelativeModuleSegments,
    findEffectiveModulePrefix,
    getAllUnits,
    getRawDisplayName,
    isTestUnit,
    sanitizeSizeTuple,
} from "./shared.ts";

interface PackageNode {
    name: string;
    fullPath: string;
    children: Map<string, PackageNode>;
    units: ProcessedClassInstance[];
}

interface PackedRect {
    id: string;
    width: number;
    depth: number;
    x: number;
    z: number;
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
const DISTRICT_PADDING = 1.35;
const FRONT_LABEL_STRIP = 1.35;
const PLATFORM_THICKNESS = 0.45;
const MAX_PLATFORM_DEPTH = 3;

const DISTRICT_COLORS = [
    "#cbd5e1", // depth 0: top-level module
    "#94a3b8", // depth 1: submodule
    "#64748b", // depth 2: subpackage
];

const TOP_MODULE_SWATCHES = [
    "#bae6fd", // sky-200
    "#99f6e4", // teal-200
    "#c7d2fe", // indigo-200
    "#fde68a", // amber-200
    "#fbcfe8", // pink-200
    "#ddd6fe", // violet-200
    "#a7f3d0", // emerald-200
    "#cbd5e1", // slate-300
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

/**
 * Compacts single-child chains with no direct units (e.g. a -> b -> c becomes "a.b.c")
 * so empty intermediate platforms are not stacked needlessly.
 */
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

/**
 * Shelf-packs a list of rectangles into a compact near-square bounding box with zero overlaps.
 */
function packRectangles(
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

    const packed = packRectangles(packInputs, DISTRICT_GAP);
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

export function computeCodeCityLayout(projectData: ProjectAnalysisDTO): SceneLayoutResult {
    const testUnitSet = new Set(projectData.testClasses || []);
    const allUnits = getAllUnits(projectData);
    const nonTestUnits = allUnits.filter((u) => !isTestUnit(u, testUnitSet));
    const testUnits = allUnits.filter((u) => isTestUnit(u, testUnitSet));

    const prefixInfo = findEffectiveModulePrefix(nonTestUnits);

    const root: PackageNode = {
        name: projectData.projectName || "project",
        fullPath: "",
        children: new Map(),
        units: [],
    };

    for (const unit of nonTestUnits) {
        const relSegments = extractRelativeModuleSegments(unit, prefixInfo);
        insertIntoTree(root, relSegments, unit);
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
    const legendLabels: { label: string; color?: string }[] = [];

    // Center the entire city around (0, 0, 0) in XZ
    const rootOffsetX = -measuredRoot.width / 2;
    const rootOffsetZ = -measuredRoot.depth / 2;

    const projectLabel = projectData.projectName || "Project";

    const emitMeasured = (
        measured: MeasuredNode,
        originX: number,
        originZ: number,
        baseY: number,
        rowIdx: number,
        parentBreadcrumb: string[],
        topColor?: string,
    ) => {
        const isDistrict = measured.depthLevel >= 0;
        const padding = measured.depthLevel === 0 ? DISTRICT_PADDING * 1.15 : DISTRICT_PADDING;
        const nextBaseY = isDistrict ? baseY + PLATFORM_THICKNESS : baseY;
        const currentBreadcrumb = isDistrict
            ? [...parentBreadcrumb, measured.node.name]
            : parentBreadcrumb;

        if (isDistrict) {
            const color =
                measured.depthLevel === 0 && topColor
                    ? topColor
                    : DISTRICT_COLORS[Math.min(measured.depthLevel, DISTRICT_COLORS.length - 1)];
            platforms.push({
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
            });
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
            );
        });
    };

    // Base city ground slab under all top-level districts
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
    // Re-index cube.rowIdx to match compactRows indices
    compactRows.forEach((rowCubes, idx) => {
        for (const cube of rowCubes) {
            cube.rowIdx = idx;
        }
    });

    disambiguateDisplayNames(cubes, rawNameCounts);

    return {
        cubes,
        classPosMap,
        boxes: [],
        rings: [],
        platforms,
        ringByCubeId: {},
        rows: compactRows,
        bounds: computeSceneBounds(cubes, [], [], platforms),
        cameraPreset: "isometric",
        legendLabels,
    };
}
