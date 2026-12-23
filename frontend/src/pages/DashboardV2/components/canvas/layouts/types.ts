import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { HexagonalLayer, HexagonalRole } from "../../../../../types/analysis/ArchitecturalSignals.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";

export type SceneLayoutMode = "layers" | "concentric" | "codeCity";

export type CameraPreset = "isometric" | "layered" | "hexagonal";

export type LayerTierIndex = 0 | 1 | 2 | 3;

export interface CubeLayerInfo {
    tierIndex: LayerTierIndex | null;
    tierLabel: string;
}

export interface LayerFloorSpec {
    id: string;
    key: string;
    label: string;
    orderLabel: string;
    tierIndex: LayerTierIndex | null;
    classCount: number;
    position: [number, number, number];
    size: [number, number, number];
    color: string;
    accentColor: string;
}

export type HexagonalRingIndex = 0 | 1 | 2 | 3;

export interface ConcentricRingSpec {
    ringIndex: HexagonalRingIndex;
    innerRadius: number;
    outerRadius: number;
    baseY: number;
    topY: number;
    thickness: number;
    color: string;
    orderLabel: string;
    shortLabel: string;
    classCount: number;
    label: string;
}

export interface DistrictPlatformSpec {
    id: string;
    label: string;
    breadcrumb: string[];
    classCount: number;
    depth: number;
    position: [number, number, number];
    size: [number, number, number];
    color: string;
}

export interface DistrictRoadSpec {
    id: string;
    fromDistrictId: string;
    toDistrictId: string;
    fromLabel: string;
    toLabel: string;
    forwardCount: number;
    backwardCount: number;
    totalCount: number;
    width: number;
    points: [number, number, number][];
}

export interface RadialSectorSpec {
    id: string;
    label: string;
    startAngle: number;
    endAngle: number;
    outerRadius: number;
    color: string;
    classCount: number;
}

export interface ModuleOption {
    key: string;
    label: string;
    count: number;
}

export interface LayoutOptions {
    moduleFilter?: string | null;
}

export interface CubeRingInfo {
    ringIndex: HexagonalRingIndex;
    ringLabel: string;
    role: HexagonalRole;
    isPort: boolean;
    explicitLayer?: HexagonalLayer | null;
}

export interface SceneBounds {
    centerX: number;
    centerY: number;
    centerZ: number;
    width: number;
    height: number;
    depth: number;
    minY: number;
    maxZ: number;
}

export interface SceneLayoutResult {
    cubes: CompUnitVisual[];
    classPosMap: Record<string, [number, number, number]>;
    floors: LayerFloorSpec[];
    rings: ConcentricRingSpec[];
    platforms: DistrictPlatformSpec[];
    districtRoads: DistrictRoadSpec[];
    sectors?: RadialSectorSpec[];
    availableModules?: ModuleOption[];
    ringByCubeId: Record<string, CubeRingInfo>;
    layerByCubeId: Record<string, CubeLayerInfo>;
    rows: CompUnitVisual[][];
    bounds: SceneBounds;
    cameraPreset: CameraPreset;
    legendLabels?: { key?: string; label: string; color?: string }[];
}

export interface DependencyEdge {
    key: string;
    source: string;
    target: string;
    sourceLabel: string;
    targetLabel: string;
    from: [number, number, number];
    to: [number, number, number];
}

export interface LayoutDefinition {
    id: SceneLayoutMode;
    label: string;
    title: string;
    cameraPreset: CameraPreset;
    compute: (projectData: ProjectAnalysisDTO, options?: LayoutOptions) => SceneLayoutResult;
}
