import React from "react";
import type { ProcessedClassInstance } from "../../../../types/ProcessedClassInstance.ts";
import { inferHexagonalRole } from "../canvas/layouts/sceneLayouts.ts";

const metricDescriptions = {
    linesOfCode: "Lines of Code: Total number of lines in this class.",
    numberOfMethods: "Number of Methods: Total methods defined in this class.",
    sumOfExecutableStatements: "Statements: Number of executable statements.",
    approxMcCabeCC: "Cyclomatic Complexity: Measures the number of linearly independent paths.",
    maxMethodMcCabeCC: "Max Method CC: Maximum cyclomatic complexity of any method in this class.",
    improvedCC: "Improved CC: Enhanced cyclomatic complexity metric.",
    afferentCoupling: "Afferent Coupling (Ca): Number of classes that depend on this class.",
    efferentCoupling: "Efferent Coupling (Ce): Number of classes this class depends on.",
    instability: "Instability: Ce / (Ca + Ce), ranges from 0 (stable) to 1 (unstable).",
    lackOfCohesion1: "LCOM1: Lack of Cohesion metric 1.",
    lackOfCohesion2: "LCOM2: Lack of Cohesion metric 2.",
    lackOfCohesion3: "LCOM3: Lack of Cohesion metric 3.",
    lackOfCohesion4: "LCOM4: Lack of Cohesion metric 4.",
    lackOfCohesion5: "LCOM5: Lack of Cohesion metric 5.",
};

const LabelWithTooltip: React.FC<{ label: string; description: string }> = ({ label, description }) => (
    <span className="flex items-center gap-1">
        {label}
        <button
            type="button"
            className="text-xs text-gray-600 cursor-help rounded px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-swamp-500"
            title={description}
            aria-label={description}
            style={{ borderBottom: "1px dotted #666" }}
        >
            ?
        </button>
    </span>
);

const formatShortClassName = (dep: string): string => {
    const lastDot = dep.lastIndexOf(".");
    return lastDot >= 0 ? dep.substring(lastDot + 1) : dep;
};

const ProcessedClassInfoCard: React.FC<{ unit: ProcessedClassInstance | null }> = ({ unit }) => {
    if (!unit) {
        return (
            <div className="flex items-center justify-center h-full text-gray-500">
                Select a class to see details.
            </div>
        );
    }

    const classInstance = unit.classInstance ?? {};
    const classLayerAnnotation = classInstance.layerAnnotation ?? "UNKNOWN";
    const rawFileType = classInstance.javaFileType;
    const formattedFileType = rawFileType ? rawFileType.replace(/_/g, " ") : null;
    const trimmedPackage = classInstance.packageName?.trim();
    const packageName = trimmedPackage && trimmedPackage !== "default"
        ? trimmedPackage
        : null;
    const analysis = unit.classAnalysisInstance ?? {};
    const programMetrics = analysis.programMetrics ?? {};
    const complexityMetrics = analysis.complexityMetrics ?? {};
    const couplingMetrics = analysis.couplingMetrics ?? {};
    const cohesionMetrics = analysis.cohesionMetrics ?? null;
    const architecturalSignals = analysis.architecturalSignals ?? null;
    const effectiveHexRole = inferHexagonalRole(unit);
    const formattedHexRole =
        effectiveHexRole && effectiveHexRole !== "UNKNOWN"
            ? effectiveHexRole.replace(/_/g, " ")
            : null;
    const hasCohesionMetrics =
        cohesionMetrics != null &&
        [
            cohesionMetrics.lackOfCohesion1,
            cohesionMetrics.lackOfCohesion2,
            cohesionMetrics.lackOfCohesion3,
            cohesionMetrics.lackOfCohesion4,
            cohesionMetrics.lackOfCohesion5,
        ].some((value) => value != null);

    return (
        <div className="bg-white/30 backdrop-blur-md rounded-2xl p-7 text-[15px] h-full flex flex-col overflow-y-auto">
            {/* Header */}
            <div className="mb-5">
                <div className="text-2xl font-bold text-swamp-900 break-words">{classInstance.name ?? ""}</div>
                {packageName && (
                    <div className="text-xs text-gray-500 break-all">{packageName}</div>
                )}
                <div className="flex flex-wrap items-center gap-2 mt-1">
                    <div className="text-[15px] font-semibold text-primary">{classLayerAnnotation}</div>
                    {formattedFileType && (
                        <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-swamp-100 text-swamp-800 border border-swamp-200">
                            {formattedFileType}
                        </span>
                    )}
                    {formattedHexRole && formattedHexRole !== "UNKNOWN" && (
                        <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
                            {formattedHexRole}
                        </span>
                    )}
                    {architecturalSignals?.domainPure && (
                        <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Pure Domain
                        </span>
                    )}
                </div>
            </div>

            {/* Program Metrics */}
            <div className="mb-5 pb-2 border-b border-gray-border">
                <div className="text-primary font-semibold text-xs mb-2 tracking-wide">Program Metrics</div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                    <LabelWithTooltip label="LOC:" description={metricDescriptions.linesOfCode} />
                    <div className="font-medium">{programMetrics.linesOfCode ?? classInstance.linesOfCode ?? 0}</div>
                    <LabelWithTooltip label="Methods:" description={metricDescriptions.numberOfMethods} />
                    <div className="font-medium">{programMetrics.numberOfMethods ?? classInstance.methods?.length ?? 0}</div>
                    <LabelWithTooltip label="Statements:" description={metricDescriptions.sumOfExecutableStatements} />
                    <div className="font-medium">{programMetrics.sumOfExecutableStatements ?? classInstance.statements?.length ?? 0}</div>
                </div>
            </div>

            {/* Complexity */}
            <div className="mb-5 pb-2 border-b border-gray-border">
                <div className="text-primary font-semibold text-xs mb-2 tracking-wide">Complexity</div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                    <LabelWithTooltip label="CC:" description={metricDescriptions.approxMcCabeCC} />
                    <div className="font-medium">{complexityMetrics.approxMcCabeCC ?? 0}</div>
                    <LabelWithTooltip label="Max Method CC:" description={metricDescriptions.maxMethodMcCabeCC} />
                    <div className="font-medium">
                        {typeof complexityMetrics.maxMethodMcCabeCC === "number"
                            ? complexityMetrics.maxMethodMcCabeCC
                            : "0"}
                    </div>
                    <LabelWithTooltip label="Improved CC:" description={metricDescriptions.improvedCC} />
                    <div className="font-medium">
                        {typeof complexityMetrics.improvedCC === "number"
                            ? complexityMetrics.improvedCC.toFixed(3)
                            : "0.000"}
                    </div>
                </div>
            </div>

            {/* Coupling */}
            <div className="mb-5 pb-2 border-b border-gray-border">
                <div className="text-primary font-semibold text-xs mb-2 tracking-wide">Coupling</div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                    <LabelWithTooltip label="Ca (Afferent):" description={metricDescriptions.afferentCoupling} />
                    <div className="font-medium">{couplingMetrics.afferentCoupling ?? 0}</div>
                    <LabelWithTooltip label="Ce (Efferent):" description={metricDescriptions.efferentCoupling} />
                    <div className="font-medium">{couplingMetrics.efferentCoupling ?? 0}</div>
                    <LabelWithTooltip label="Instability:" description={metricDescriptions.instability} />
                    <div className="font-medium">
                        {typeof couplingMetrics.instability === "number"
                            ? couplingMetrics.instability.toFixed(3)
                            : "0.000"}
                    </div>
                </div>
            </div>

            {/* Cohesion */}
            <div className="mb-5 pb-2 border-b border-gray-border">
                <div className="text-primary font-semibold text-xs mb-2 tracking-wide">Cohesion</div>
                {hasCohesionMetrics ? (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                        <LabelWithTooltip label="LCOM1:" description={metricDescriptions.lackOfCohesion1} />
                        <div className="font-medium">{cohesionMetrics.lackOfCohesion1 ?? "N/A"}</div>
                        <LabelWithTooltip label="LCOM2:" description={metricDescriptions.lackOfCohesion2} />
                        <div className="font-medium">{cohesionMetrics.lackOfCohesion2 ?? "N/A"}</div>
                        <LabelWithTooltip label="LCOM3:" description={metricDescriptions.lackOfCohesion3} />
                        <div className="font-medium">{cohesionMetrics.lackOfCohesion3 ?? "N/A"}</div>
                        <LabelWithTooltip label="LCOM4:" description={metricDescriptions.lackOfCohesion4} />
                        <div className="font-medium">{cohesionMetrics.lackOfCohesion4 ?? "N/A"}</div>
                        <LabelWithTooltip label="LCOM5:" description={metricDescriptions.lackOfCohesion5} />
                        <div className="font-medium">
                            {typeof cohesionMetrics.lackOfCohesion5 === "number"
                                ? cohesionMetrics.lackOfCohesion5.toFixed(3)
                                : "N/A"}
                        </div>
                    </div>
                ) : (
                    <div className="text-sm text-gray-500 italic">
                        N/A (not applicable for this type)
                    </div>
                )}
            </div>

            {/* Dependencies */}
            <div>
                <div className="text-primary font-semibold text-xs mb-2 tracking-wide">Classes that depend on this:</div>
                <div className="flex flex-wrap gap-2 mb-3">
                    {(classInstance.dependentClasses?.length ?? 0) > 0
                        ? classInstance.dependentClasses.map((dep: string) => (
                            <span
                                key={dep}
                                title={dep}
                                className="bg-bright-turquoise-100 text-bright-turquoise-800 px-2 py-0.5 rounded-full text-xs font-medium border border-bright-turquoise-200 shadow-sm"
                            >
                    {formatShortClassName(dep)}
                </span>
                        ))
                        : <span className="text-gray-500 italic">No dependencies</span>
                    }
                </div>
                <div className="text-primary font-semibold text-xs mb-2 tracking-wide">Depends on:</div>
                <div className="flex flex-wrap gap-2">
                    {(classInstance.classDependencies?.length ?? 0) > 0
                        ? classInstance.classDependencies.map((dep: string) => (
                            <span
                                key={dep}
                                title={dep}
                                className="bg-swamp-100 text-swamp-800 px-2 py-0.5 rounded-full text-xs font-medium border border-swamp-200 shadow-sm"
                            >
                    {formatShortClassName(dep)}
                </span>
                        ))
                        : <span className="text-gray-500 italic">No dependencies</span>
                    }
                </div>
            </div>
        </div>
    );
};

export default ProcessedClassInfoCard;