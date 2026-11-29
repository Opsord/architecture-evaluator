import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import { LayerAnnotation } from "../../../../../types/class/LayerAnnotation.ts";
import type { LayoutDefinition, LayoutOptions, SceneLayoutMode, SceneLayoutResult } from "./types.ts";
import {
    extractRelativeModuleSegments,
    findEffectiveModulePrefix,
    getAllUnits,
    inferHexagonalRole,
    isTestUnit,
} from "./shared.ts";
import { computeLayersLayout } from "./layersLayout.ts";
import { computeFlowLayout } from "./flowLayout.ts";
import { computeConcentricLayout } from "./concentricLayout.ts";
import { computeCodeCityLayout } from "./codeCityLayout.ts";

export type {
    CameraPreset,
    ConcentricRingSpec,
    CubeRingInfo,
    DependencyEdge,
    DistrictPlatformSpec,
    HexagonalRingIndex,
    LayoutBox,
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
    shouldShowDependencyEdge,
} from "./shared.ts";

export const LAYOUT_REGISTRY: readonly LayoutDefinition[] = [
    {
        id: "layers",
        label: "Layers",
        title: "Group classes by Spring/JPA architectural layers",
        cameraPreset: "front",
        compute: computeLayersLayout,
    },
    {
        id: "flow",
        label: "Flow",
        title: "Group classes by stability (Instability I) from entry points to stable foundation",
        cameraPreset: "front",
        compute: computeFlowLayout,
    },
    {
        id: "concentric",
        label: "Hexagonal",
        title: "Concentric rings (Domain, Application, Ports, Adapters) with outward dependency violation detection",
        cameraPreset: "front",
        compute: computeConcentricLayout,
    },
    {
        id: "codeCity",
        label: "Code City",
        title: "3D nested package districts with building height = LOC and footprint = methods",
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

    const prefixInfo = findEffectiveModulePrefix(nonTestUnits);
    const topDistricts = new Set(
        nonTestUnits.map((u) => extractRelativeModuleSegments(u, prefixInfo)[0]),
    );
    if (topDistricts.size >= 3) {
        return "codeCity";
    }

    return "flow";
}
