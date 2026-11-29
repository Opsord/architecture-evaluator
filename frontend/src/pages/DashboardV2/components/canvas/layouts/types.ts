import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { HexagonalRole } from "../../../../../types/analysis/ArchitecturalSignals.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";

export type SceneLayoutMode = "layers" | "flow" | "concentric" | "codeCity";

export type CameraPreset = "front" | "isometric";

export interface LayoutBox {
    rowIdx: number;
    boxPos: [number, number, number];
    boxSize: [number, number, number];
    label: string;
}

export type HexagonalRingIndex = 0 | 1 | 2 | 3;

export interface ConcentricRingSpec {
    ringIndex: HexagonalRingIndex;
    innerRadius: number;
    outerRadius: number;
    z: number;
    color: string;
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
}

export interface SceneBounds {
    centerX: number;
    centerY: number;
    centerZ: number;
    width: number;
    height: number;
    depth: number;
    maxZ: number;
}

export interface SceneLayoutResult {
    cubes: CompUnitVisual[];
    classPosMap: Record<string, [number, number, number]>;
    boxes: LayoutBox[];
    rings: ConcentricRingSpec[];
    platforms: DistrictPlatformSpec[];
    sectors?: RadialSectorSpec[];
    availableModules?: ModuleOption[];
    ringByCubeId: Record<string, CubeRingInfo>;
    rows: CompUnitVisual[][];
    bounds: SceneBounds;
    cameraPreset: CameraPreset;
    legendLabels?: { label: string; color?: string }[];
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

export interface RowGroup {
    key: string;
    label: string;
    units: ProcessedClassInstance[];
}

export interface LayoutDefinition {
    id: SceneLayoutMode;
    label: string;
    title: string;
    cameraPreset: CameraPreset;
    compute: (projectData: ProjectAnalysisDTO, options?: LayoutOptions) => SceneLayoutResult;
}
