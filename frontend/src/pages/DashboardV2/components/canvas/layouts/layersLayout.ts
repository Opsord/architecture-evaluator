import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { RowGroup, SceneLayoutResult } from "./types.ts";
import { layoutRowGroups } from "./shared.ts";

const LAYER_CATEGORIES = [
    { key: "controllers", label: "Controllers" },
    { key: "services", label: "Services" },
    { key: "repositories", label: "Repositories" },
    { key: "entities_documents", label: "Entities & Documents" },
    { key: "testClasses", label: "Test Classes" },
    { key: "otherClasses", label: "Other Classes" },
] as const;

type LayerCategoryKey = (typeof LAYER_CATEGORIES)[number]["key"];

function unitsForLayerCategory(
    projectData: ProjectAnalysisDTO,
    key: LayerCategoryKey,
): ProcessedClassInstance[] {
    if (key === "entities_documents") {
        return [...(projectData.entities || []), ...(projectData.documents || [])];
    }
    return projectData[key] || [];
}

export function computeLayersLayout(projectData: ProjectAnalysisDTO): SceneLayoutResult {
    const groups: RowGroup[] = LAYER_CATEGORIES.map((cat) => ({
        key: cat.key,
        label: cat.label,
        units: unitsForLayerCategory(projectData, cat.key),
    })).filter((group) => group.units.length > 0);

    return layoutRowGroups(groups);
}
