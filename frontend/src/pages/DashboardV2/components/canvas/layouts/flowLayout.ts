import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { RowGroup, SceneLayoutResult } from "./types.ts";
import { getAllUnits, isTestUnit, layoutRowGroups } from "./shared.ts";

export function computeFlowLayout(projectData: ProjectAnalysisDTO): SceneLayoutResult {
    const testUnitSet = new Set(projectData.testClasses || []);
    const allUnits = getAllUnits(projectData);
    const entryPoints: ProcessedClassInstance[] = [];
    const coordinators: ProcessedClassInstance[] = [];
    const balanced: ProcessedClassInstance[] = [];
    const foundation: ProcessedClassInstance[] = [];
    const isolated: ProcessedClassInstance[] = [];
    const testUnits: ProcessedClassInstance[] = [];

    for (const unit of allUnits) {
        if (isTestUnit(unit, testUnitSet)) {
            testUnits.push(unit);
            continue;
        }
        const coupling = unit.classAnalysisInstance?.couplingMetrics;
        const ca = coupling?.afferentCoupling ?? unit.classInstance?.dependentClasses?.length ?? 0;
        const ce = coupling?.efferentCoupling ?? unit.classInstance?.classDependencies?.length ?? 0;
        const instability =
            coupling?.instability ?? (ca + ce > 0 ? ce / (ca + ce) : 0);

        if (ca === 0 && ce === 0) {
            isolated.push(unit);
        } else if (ca === 0 && ce > 0) {
            entryPoints.push(unit);
        } else if (instability > 0.6) {
            coordinators.push(unit);
        } else if (instability >= 0.2) {
            balanced.push(unit);
        } else {
            foundation.push(unit);
        }
    }

    const groups: RowGroup[] = [
        { key: "flow-entry", label: "Entry Points (I = 1.0)", units: entryPoints },
        { key: "flow-high", label: "Coordinators (I > 0.6)", units: coordinators },
        { key: "flow-core", label: "Balanced Core (0.2 – 0.6)", units: balanced },
        { key: "flow-stable", label: "Stable Foundation (I < 0.2)", units: foundation },
        { key: "flow-isolated", label: "Isolated (Ca = 0, Ce = 0)", units: isolated },
        { key: "flow-tests", label: "Test Classes", units: testUnits },
    ].filter((group) => group.units.length > 0);

    return layoutRowGroups(groups);
}
