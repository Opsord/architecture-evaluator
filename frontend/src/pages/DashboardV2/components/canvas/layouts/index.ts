import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import { LayerAnnotation } from "../../../../../types/class/LayerAnnotation.ts";
import type { LayoutDefinition, LayoutOptions, SceneLayoutMode, SceneLayoutResult } from "./types.ts";
import {
    getAllUnits,
    inferHexagonalRole,
    isTestUnit,
} from "./shared.ts";
import { computeLayersLayout } from "./layersLayout.ts";
import { computeConcentricLayout } from "./concentricLayout.ts";
import { computeCodeCityLayout } from "./codeCityLayout.ts";

export type {
    CameraPreset,
    ConcentricRingSpec,
    CubeLayerInfo,
    CubeRingInfo,
    DependencyEdge,
    DistrictPlatformSpec,
    DistrictRoadSpec,
    HexagonalRingIndex,
    LayerFloorSpec,
    LayerTierIndex,
    LayoutDefinition,
    LayoutOptions,
    ModuleOption,
    RadialSectorSpec,
    SceneBounds,
    SceneLayoutMode,
    SceneLayoutResult,
} from "./types.ts";

export {
    buildDependencyEdges,
    inferHexagonalRole,
    isHexagonalViolation,
    isLayerViolation,
    shouldShowDependencyEdge,
} from "./shared.ts";

export {
    buildViolationExportFilename,
    buildViolationReport,
    formatViolationReportJson,
    formatViolationReportMarkdown,
} from "./violationReport.ts";
export type {
    BuildViolationReportParams,
    ViolationArchitecture,
    ViolationCoverage,
    ViolationDependency,
    ViolationEndpoint,
    ViolationEvidence,
    ViolationGroup,
    ViolationKind,
    ViolationOffender,
    ViolationReport,
    ViolationRuleId,
    ViolationRuleSummary,
    ViolationSeverity,
    ViolationTargetSummary,
} from "./violationReport.ts";

export const LAYOUT_REGISTRY: readonly LayoutDefinition[] = [
    {
        id: "layers",
        label: "Layers",
        title: "Stacked 3D Spring/JPA floors with module sub-platforms and reverse-layer violation detection",
        cameraPreset: "layered",
        compute: computeLayersLayout,
    },
    {
        id: "concentric",
        label: "Hexagonal",
        title: "3D stepped hexagonal terraces (Domain, Application, Ports, Adapters) with outward violation detection",
        cameraPreset: "hexagonal",
        compute: computeConcentricLayout,
    },
    {
        id: "codeCity",
        label: "Code City",
        title: "3D package districts with inter-district roads and elevated skybridges on selection",
        cameraPreset: "isometric",
        compute: computeCodeCityLayout,
    },
] as const;

const LAYOUT_BY_ID = new Map<SceneLayoutMode, LayoutDefinition>(
    LAYOUT_REGISTRY.map((def) => [def.id, def]),
);

export function computeSceneLayout(
    projectData: ProjectAnalysisDTO,
    mode: SceneLayoutMode,
    options?: LayoutOptions,
): SceneLayoutResult {
    const def = LAYOUT_BY_ID.get(mode) ?? LAYOUT_REGISTRY[0];
    return def.compute(projectData, options);
}

export function suggestDefaultLayout(projectData: ProjectAnalysisDTO): SceneLayoutMode {
    const testUnitSet = new Set(projectData.testClasses || []);
    const nonTestUnits = getAllUnits(projectData).filter((u) => !isTestUnit(u, testUnitSet));
    if (nonTestUnits.length === 0) {
        return "layers";
    }

    let portCount = 0;
    let adapterCount = 0;
    for (const u of nonTestUnits) {
        const role = inferHexagonalRole(u);
        if (role === "PORT" || role === "INBOUND_PORT" || role === "OUTBOUND_PORT") {
            portCount++;
        } else if (role === "DRIVING_ADAPTER" || role === "DRIVEN_ADAPTER") {
            adapterCount++;
        }
    }
    if (portCount >= 2 && adapterCount >= 2) {
        return "concentric";
    }

    const otherCount = nonTestUnits.filter((u) => {
        const layer = u.classInstance?.layerAnnotation;
        return !layer || layer === LayerAnnotation.OTHER || layer === LayerAnnotation.UNKNOWN;
    }).length;

    if (otherCount / nonTestUnits.length <= 0.5) {
        return "layers";
    }

    return "codeCity";
}
