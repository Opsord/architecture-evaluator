import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";
import type {
    CubeLayerInfo,
    DistrictPlatformSpec,
    LayerFloorSpec,
    LayerTierIndex,
    LayoutOptions,
    SceneLayoutResult,
} from "./types.ts";
import {
    allocateUniqueId,
    buildModuleColorMap,
    computeSceneBounds,
    disambiguateDisplayNames,
    extractTopModuleKey,
    getAllUnits,
    getCubeSize,
    getRawDisplayName,
    packRectangles,
    resolveModuleScope,
    sanitizeSizeTuple,
} from "./shared.ts";

interface LayerCategoryDef {
    key: "controllers" | "services" | "repositories" | "entities_documents" | "otherClasses" | "testClasses";
    orderLabel: string;
    label: string;
    tierIndex: LayerTierIndex | null;
    color: string;
    accentColor: string;
    isTest?: boolean;
}

const LAYER_CATEGORIES: readonly LayerCategoryDef[] = [
    {
        key: "controllers",
        orderLabel: "01",
        label: "Controllers",
        tierIndex: 0,
        color: "#e0f2fe",
        accentColor: "#0284c7",
    },
    {
        key: "services",
        orderLabel: "02",
        label: "Services",
        tierIndex: 1,
        color: "#ccfbf1",
        accentColor: "#0d9488",
    },
    {
        key: "repositories",
        orderLabel: "03",
        label: "Repositories",
        tierIndex: 2,
        color: "#e0e7ff",
        accentColor: "#4f46e5",
    },
    {
        key: "entities_documents",
        orderLabel: "04",
        label: "Entities & Documents",
        tierIndex: 3,
        color: "#d1fae5",
        accentColor: "#059669",
    },
    {
        key: "otherClasses",
        orderLabel: "05",
        label: "Other Classes",
        tierIndex: null,
        color: "#f1f5f9",
        accentColor: "#64748b",
    },
    {
        key: "testClasses",
        orderLabel: "06",
        label: "Test Classes",
        tierIndex: null,
        color: "#e2e8f0",
        accentColor: "#94a3b8",
        isTest: true,
    },
] as const;

const CUBE_GAP = 1.1;
const SUB_PLATFORM_PADDING = 1.1;
const SUB_PLATFORM_LABEL_STRIP = 1.2;
const SUB_PLATFORM_THICKNESS = 0.32;
const SUB_PLATFORM_GAP = 1.6;
const FLOOR_PADDING_X = 2.0;
const FLOOR_PADDING_Z = 1.8;
const FLOOR_FRONT_LABEL_STRIP = 1.9;
const FLOOR_THICKNESS = 0.42;
const FLOOR_VERTICAL_CLEARANCE = 4.6;
const MIN_FLOOR_WIDTH = 14;
const MIN_FLOOR_DEPTH = 7;

interface MeasuredGrid {
    width: number;
    depth: number;
    maxHeight: number;
    items: {
        unit: ProcessedClassInstance;
        size: [number, number, number];
        localX: number;
        localZ: number;
    }[];
}

function unitsForLayerCategory(
    projectData: ProjectAnalysisDTO,
    key: LayerCategoryDef["key"],
): ProcessedClassInstance[] {
    if (key === "entities_documents") {
        return [...(projectData.entities || []), ...(projectData.documents || [])];
    }
    return projectData[key] || [];
}

function measureUnitGrid(units: ProcessedClassInstance[]): MeasuredGrid {
    const sorted = [...units].sort(
        (a, b) => (b.classInstance?.linesOfCode ?? 0) - (a.classInstance?.linesOfCode ?? 0),
    );
    const cols = Math.max(1, Math.ceil(Math.sqrt(sorted.length * 1.4)));
    const rowsCount = Math.ceil(sorted.length / cols);
    const sizes = sorted.map(getCubeSize);

    const colWidths = new Array<number>(cols).fill(0);
    const rowDepths = new Array<number>(rowsCount).fill(0);
    let maxHeight = 1;

    sorted.forEach((_, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        colWidths[col] = Math.max(colWidths[col], sizes[idx][0]);
        rowDepths[row] = Math.max(rowDepths[row], sizes[idx][2]);
        maxHeight = Math.max(maxHeight, sizes[idx][1]);
    });

    const colOffsets: number[] = [];
    let accX = 0;
    for (let c = 0; c < cols; c++) {
        colOffsets.push(accX);
        accX += colWidths[c] + CUBE_GAP;
    }

    const rowOffsets: number[] = [];
    let accZ = 0;
    for (let r = 0; r < rowsCount; r++) {
        rowOffsets.push(accZ);
        accZ += rowDepths[r] + CUBE_GAP;
    }

    const items = sorted.map((unit, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        return {
            unit,
            size: sizes[idx],
            localX: colOffsets[col] + colWidths[col] / 2,
            localZ: rowOffsets[row] + rowDepths[row] / 2,
        };
    });

    return {
        width: Math.max(0, accX - CUBE_GAP),
        depth: Math.max(0, accZ - CUBE_GAP),
        maxHeight,
        items,
    };
}

interface MeasuredFloor {
    def: LayerCategoryDef;
    units: ProcessedClassInstance[];
    width: number;
    depth: number;
    maxContentHeight: number;
    moduleBlocks: {
        moduleKey: string;
        color: string;
        x: number;
        z: number;
        width: number;
        depth: number;
        grid: MeasuredGrid;
    }[];
    directGrid: MeasuredGrid | null;
}

export function computeLayersLayout(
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
    const scopedSet = new Set(scopedUnits);

    const moduleColorMap = buildModuleColorMap(availableModules.map((m) => m.key));
    const useModuleSubPlatforms = availableModules.length >= 2 && !activeModuleFilter;

    const measuredFloors: MeasuredFloor[] = [];

    for (const def of LAYER_CATEGORIES) {
        const rawUnits = unitsForLayerCategory(projectData, def.key);
        const units = activeModuleFilter ? rawUnits.filter((u) => scopedSet.has(u)) : rawUnits;
        if (units.length === 0) continue;

        if (useModuleSubPlatforms) {
            const byModule = new Map<string, ProcessedClassInstance[]>();
            for (const unit of units) {
                const modKey = extractTopModuleKey(unit, prefixInfo);
                const list = byModule.get(modKey);
                if (list) list.push(unit);
                else byModule.set(modKey, [unit]);
            }

            const entries = Array.from(byModule.entries()).sort(
                (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]),
            );

            const measuredEntries = entries.map(([modKey, modUnits]) => {
                const grid = measureUnitGrid(modUnits);
                const width = grid.width + SUB_PLATFORM_PADDING * 2;
                const depth = grid.depth + SUB_PLATFORM_PADDING * 2 + SUB_PLATFORM_LABEL_STRIP;
                return { modKey, grid, width, depth };
            });

            const packed = packRectangles(
                measuredEntries.map((e) => ({ id: e.modKey, width: e.width, depth: e.depth })),
                SUB_PLATFORM_GAP,
            );
            const rectById = new Map(packed.rects.map((r) => [r.id, r]));

            let maxContentHeight = 1;
            const moduleBlocks = measuredEntries.map((entry) => {
                const rect = rectById.get(entry.modKey)!;
                maxContentHeight = Math.max(
                    maxContentHeight,
                    entry.grid.maxHeight + SUB_PLATFORM_THICKNESS,
                );
                return {
                    moduleKey: entry.modKey,
                    color: moduleColorMap.get(entry.modKey) ?? "#cbd5e1",
                    x: rect.x,
                    z: rect.z,
                    width: entry.width,
                    depth: entry.depth,
                    grid: entry.grid,
                };
            });

            measuredFloors.push({
                def,
                units,
                width: Math.max(MIN_FLOOR_WIDTH, packed.width + FLOOR_PADDING_X * 2),
                depth: Math.max(
                    MIN_FLOOR_DEPTH,
                    packed.depth + FLOOR_PADDING_Z * 2 + FLOOR_FRONT_LABEL_STRIP,
                ),
                maxContentHeight,
                moduleBlocks,
                directGrid: null,
            });
        } else {
            const directGrid = measureUnitGrid(units);
            measuredFloors.push({
                def,
                units,
                width: Math.max(MIN_FLOOR_WIDTH, directGrid.width + FLOOR_PADDING_X * 2),
                depth: Math.max(
                    MIN_FLOOR_DEPTH,
                    directGrid.depth + FLOOR_PADDING_Z * 2 + FLOOR_FRONT_LABEL_STRIP,
                ),
                maxContentHeight: directGrid.maxHeight,
                moduleBlocks: [],
                directGrid,
            });
        }
    }

    // Compute Y positions for each floor (Controllers at top, stacking downward)
    const floorTopYs: number[] = [];
    let currentTopY = 0;
    for (let i = 0; i < measuredFloors.length; i++) {
        if (i === 0) {
            floorTopYs.push(0);
        } else {
            const lowerHeight = measuredFloors[i].maxContentHeight;
            currentTopY -= FLOOR_THICKNESS + FLOOR_VERTICAL_CLEARANCE + lowerHeight;
            floorTopYs.push(currentTopY);
        }
    }

    // Center the vertical stack around Y = 0
    if (floorTopYs.length > 0) {
        const highestY = floorTopYs[0] + measuredFloors[0].maxContentHeight;
        const lowestY = floorTopYs[floorTopYs.length - 1] - FLOOR_THICKNESS;
        const shiftY = -(highestY + lowestY) / 2;
        for (let i = 0; i < floorTopYs.length; i++) {
            floorTopYs[i] += shiftY;
        }
    }

    const cubes: CompUnitVisual[] = [];
    const classPosMap: Record<string, [number, number, number]> = {};
    const floors: LayerFloorSpec[] = [];
    const platforms: DistrictPlatformSpec[] = [];
    const layerByCubeId: Record<string, CubeLayerInfo> = {};
    const rows: CompUnitVisual[][] = [];
    const rawNameCounts = new Map<string, number>();
    const usedIds = new Set<string>();
    const legendLabels: { key?: string; label: string; color?: string }[] = [];

    measuredFloors.forEach((mf, rowIdx) => {
        const floorTopY = floorTopYs[rowIdx];
        const floorId = `floor-${mf.def.key}`;
        floors.push({
            id: floorId,
            key: mf.def.key,
            label: mf.def.label,
            orderLabel: mf.def.orderLabel,
            tierIndex: mf.def.tierIndex,
            classCount: mf.units.length,
            position: [0, floorTopY - FLOOR_THICKNESS / 2, 0],
            size: sanitizeSizeTuple([mf.width, FLOOR_THICKNESS, mf.depth]),
            color: mf.def.color,
            accentColor: mf.def.accentColor,
        });

        legendLabels.push({
            key: floorId,
            label: `${mf.def.orderLabel} ${mf.def.label} (${mf.units.length})`,
            color: mf.def.accentColor,
        });

        const rowCubes: CompUnitVisual[] = [];
        let globalIdx = 0;

        if (mf.moduleBlocks.length > 0) {
            const contentWidth = Math.max(...mf.moduleBlocks.map((b) => b.x + b.width));
            const contentDepth = Math.max(...mf.moduleBlocks.map((b) => b.z + b.depth));
            const originX = -contentWidth / 2;
            const originZ = -(contentDepth + FLOOR_FRONT_LABEL_STRIP) / 2;

            for (const block of mf.moduleBlocks) {
                const blockCenterX = originX + block.x + block.width / 2;
                const blockCenterZ = originZ + block.z + block.depth / 2;
                const subTopY = floorTopY + SUB_PLATFORM_THICKNESS;

                platforms.push({
                    id: `${floorId}-mod-${block.moduleKey}`,
                    label: block.moduleKey,
                    breadcrumb: [mf.def.label, block.moduleKey],
                    classCount: block.grid.items.length,
                    depth: 1,
                    position: [blockCenterX, floorTopY + SUB_PLATFORM_THICKNESS / 2, blockCenterZ],
                    size: sanitizeSizeTuple([block.width, SUB_PLATFORM_THICKNESS, block.depth]),
                    color: block.color,
                });

                const gridOriginX = originX + block.x + SUB_PLATFORM_PADDING;
                const gridOriginZ = originZ + block.z + SUB_PLATFORM_PADDING;

                for (const item of block.grid.items) {
                    const rawDisplayName = getRawDisplayName(item.unit, mf.def.key, globalIdx++);
                    const rawId = item.unit.classInstance?.qualifiedName?.trim() || rawDisplayName;
                    const id = allocateUniqueId(rawId, usedIds);
                    rawNameCounts.set(rawDisplayName, (rawNameCounts.get(rawDisplayName) ?? 0) + 1);

                    const position: [number, number, number] = [
                        gridOriginX + item.localX,
                        subTopY + item.size[1] / 2,
                        gridOriginZ + item.localZ,
                    ];
                    const cubeInfo: CompUnitVisual = {
                        id,
                        data: item.unit,
                        displayName: rawDisplayName,
                        position,
                        size: item.size,
                        rowIdx,
                        isTest: mf.def.isTest,
                    };
                    cubes.push(cubeInfo);
                    rowCubes.push(cubeInfo);
                    classPosMap[id] = position;
                    layerByCubeId[id] = {
                        tierIndex: mf.def.tierIndex,
                        tierLabel: mf.def.label,
                    };
                }
            }
        } else if (mf.directGrid) {
            const gridOriginX = -mf.directGrid.width / 2;
            const gridOriginZ = -(mf.directGrid.depth + FLOOR_FRONT_LABEL_STRIP) / 2;

            for (const item of mf.directGrid.items) {
                const rawDisplayName = getRawDisplayName(item.unit, mf.def.key, globalIdx++);
                const rawId = item.unit.classInstance?.qualifiedName?.trim() || rawDisplayName;
                const id = allocateUniqueId(rawId, usedIds);
                rawNameCounts.set(rawDisplayName, (rawNameCounts.get(rawDisplayName) ?? 0) + 1);

                const position: [number, number, number] = [
                    gridOriginX + item.localX,
                    floorTopY + item.size[1] / 2,
                    gridOriginZ + item.localZ,
                ];
                const cubeInfo: CompUnitVisual = {
                    id,
                    data: item.unit,
                    displayName: rawDisplayName,
                    position,
                    size: item.size,
                    rowIdx,
                    isTest: mf.def.isTest,
                };
                cubes.push(cubeInfo);
                rowCubes.push(cubeInfo);
                classPosMap[id] = position;
                layerByCubeId[id] = {
                    tierIndex: mf.def.tierIndex,
                    tierLabel: mf.def.label,
                };
            }
        }

        rows.push(rowCubes);
    });

    disambiguateDisplayNames(cubes, rawNameCounts);

    return {
        cubes,
        classPosMap,
        floors,
        rings: [],
        platforms,
        districtRoads: [],
        availableModules,
        ringByCubeId: {},
        layerByCubeId,
        rows,
        bounds: computeSceneBounds(cubes, [], floors, platforms),
        cameraPreset: "layered",
        legendLabels,
    };
}
