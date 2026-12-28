import React, { useState } from "react";
import { FiChevronDown, FiX } from "react-icons/fi";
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
    <span className="flex items-center gap-1 text-swamp-800 dark:text-swamp-200">
        {label}
        <button
            type="button"
            className="text-[11px] text-swamp-500 dark:text-swamp-400 hover:text-primary-dark dark:hover:text-bright-turquoise-400 cursor-help rounded px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
            title={description}
            aria-label={description}
        >
            ?
        </button>
    </span>
);

const formatShortClassName = (dep: string): string => {
    const lastDot = dep.lastIndexOf(".");
    return lastDot >= 0 ? dep.substring(lastDot + 1) : dep;
};

interface AccordionSectionProps {
    title: string;
    badge?: string;
    defaultOpen?: boolean;
    children: React.ReactNode;
}

const AccordionSection: React.FC<AccordionSectionProps> = ({
    title,
    badge,
    defaultOpen = true,
    children,
}) => {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <div className="border-b border-swamp-100 dark:border-swamp-800 last:border-b-0">
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((prev) => !prev)}
                className="w-full flex items-center justify-between py-2.5 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 rounded-lg"
            >
                <span className="flex items-center gap-2">
                    <span className="text-primary-dark dark:text-bright-turquoise-400 font-semibold text-[11px] uppercase tracking-wider group-hover:text-bright-turquoise-700 dark:group-hover:text-bright-turquoise-300 transition-colors">
                        {title}
                    </span>
                    {badge && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-bright-turquoise-100/80 dark:bg-bright-turquoise-950 text-bright-turquoise-900 dark:text-bright-turquoise-300">
                            {badge}
                        </span>
                    )}
                </span>
                <FiChevronDown
                    className={`w-3.5 h-3.5 text-swamp-500 dark:text-swamp-400 transition-transform duration-150 ${
                        open ? "rotate-180 text-primary-dark dark:text-bright-turquoise-400" : ""
                    }`}
                    aria-hidden={true}
                />
            </button>
            {open && <div className="pb-3">{children}</div>}
        </div>
    );
};

interface ProcessedClassInfoCardProps {
    unit: ProcessedClassInstance | null;
    onClose?: () => void;
    onSelectDependency?: (depId: string) => void;
    canSelectDependency?: (depId: string) => boolean;
}

const ProcessedClassInfoCard: React.FC<ProcessedClassInfoCardProps> = ({
    unit,
    onClose,
    onSelectDependency,
    canSelectDependency,
}) => {
    if (!unit) {
        return null;
    }

    const classInstance = unit.classInstance ?? {};
    const classLayerAnnotation = classInstance.layerAnnotation ?? "UNKNOWN";
    const rawFileType = classInstance.javaFileType;
    const formattedFileType = rawFileType ? rawFileType.replace(/_/g, " ") : null;
    const trimmedPackage = classInstance.packageName?.trim();
    const packageName =
        trimmedPackage && trimmedPackage !== "default" ? trimmedPackage : null;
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

    const dependentClasses = classInstance.dependentClasses ?? [];
    const classDependencies = classInstance.classDependencies ?? [];
    const totalDeps = dependentClasses.length + classDependencies.length;

    const renderDepChip = (dep: string, variant: "incoming" | "outgoing") => {
        const clickable = !!onSelectDependency && (!canSelectDependency || canSelectDependency(dep));
        const baseClasses =
            variant === "incoming"
                ? "bg-violet-50 dark:bg-violet-950/70 text-violet-900 dark:text-violet-200 border-violet-200/90 dark:border-violet-700/70"
                : "bg-sky-50 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200 border-sky-200/90 dark:border-sky-700/70";

        if (clickable) {
            return (
                <button
                    key={dep}
                    type="button"
                    title={`Inspect ${dep}`}
                    onClick={() => onSelectDependency(dep)}
                    className={`${baseClasses} px-2 py-0.5 rounded-full text-xs font-medium border cursor-pointer hover:brightness-95 hover:ring-1 hover:ring-bright-turquoise-400 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500`}
                >
                    {formatShortClassName(dep)}
                </button>
            );
        }

        return (
            <span
                key={dep}
                title={dep}
                className={`${baseClasses} px-2 py-0.5 rounded-full text-xs font-medium border opacity-85`}
            >
                {formatShortClassName(dep)}
            </span>
        );
    };

    return (
        <aside
            aria-label="Class inspector"
            className="pointer-events-auto w-80 max-w-[calc(100vw-1.5rem)] max-h-full flex flex-col rounded-2xl bg-white/90 dark:bg-swamp-950/92 backdrop-blur-xl shadow-2xl border border-bright-turquoise-200/90 dark:border-swamp-700 overflow-hidden text-swamp-900 dark:text-swamp-100"
        >
            {/* Header */}
            <div className="px-4 pt-3.5 pb-3 border-b border-swamp-100 dark:border-swamp-800 bg-swamp-50/50 dark:bg-swamp-900/70">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <h2 className="text-base font-bold text-swamp-950 dark:text-swamp-50 break-words leading-snug">
                            {classInstance.name ?? ""}
                        </h2>
                        {packageName && (
                            <div className="text-[11px] text-swamp-600 dark:text-swamp-400 break-all mt-0.5">
                                {packageName}
                            </div>
                        )}
                    </div>
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close inspector"
                            title="Close (Esc)"
                            className="p-1.5 rounded-lg text-swamp-500 dark:text-swamp-400 hover:text-swamp-950 dark:hover:text-white hover:bg-bright-turquoise-100/70 dark:hover:bg-swamp-800 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                        >
                            <FiX className="w-4 h-4" aria-hidden={true} />
                        </button>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-swamp-950 dark:bg-bright-turquoise-400 text-bright-turquoise-300 dark:text-swamp-950">
                        {classLayerAnnotation}
                    </span>
                    {formattedFileType && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-swamp-100 dark:bg-swamp-800 text-swamp-800 dark:text-swamp-200 border border-swamp-200 dark:border-swamp-700">
                            {formattedFileType}
                        </span>
                    )}
                    {formattedHexRole && formattedHexRole !== "UNKNOWN" && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/80 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-700/70">
                            {formattedHexRole}
                        </span>
                    )}
                    {architecturalSignals?.domainPure && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-700/70">
                            Pure Domain
                        </span>
                    )}
                </div>
            </div>

            {/* Scrollable Accordion Sections */}
            <div className="px-4 py-1 text-xs overflow-y-auto flex-1">
                <AccordionSection title="Program Metrics" defaultOpen={true}>
                    <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
                        <LabelWithTooltip label="LOC" description={metricDescriptions.linesOfCode} />
                        <div className="font-semibold tabular-nums text-right">
                            {programMetrics.linesOfCode ?? classInstance.linesOfCode ?? 0}
                        </div>
                        <LabelWithTooltip label="Methods" description={metricDescriptions.numberOfMethods} />
                        <div className="font-semibold tabular-nums text-right">
                            {programMetrics.numberOfMethods ?? classInstance.methods?.length ?? 0}
                        </div>
                        <LabelWithTooltip label="Statements" description={metricDescriptions.sumOfExecutableStatements} />
                        <div className="font-semibold tabular-nums text-right">
                            {programMetrics.sumOfExecutableStatements ?? classInstance.statements?.length ?? 0}
                        </div>
                    </div>
                </AccordionSection>

                <AccordionSection title="Complexity" defaultOpen={true}>
                    <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
                        <LabelWithTooltip label="CC" description={metricDescriptions.approxMcCabeCC} />
                        <div className="font-semibold tabular-nums text-right">
                            {complexityMetrics.approxMcCabeCC ?? 0}
                        </div>
                        <LabelWithTooltip label="Max Method CC" description={metricDescriptions.maxMethodMcCabeCC} />
                        <div className="font-semibold tabular-nums text-right">
                            {typeof complexityMetrics.maxMethodMcCabeCC === "number"
                                ? complexityMetrics.maxMethodMcCabeCC
                                : "0"}
                        </div>
                        <LabelWithTooltip label="Improved CC" description={metricDescriptions.improvedCC} />
                        <div className="font-semibold tabular-nums text-right">
                            {typeof complexityMetrics.improvedCC === "number"
                                ? complexityMetrics.improvedCC.toFixed(3)
                                : "0.000"}
                        </div>
                    </div>
                </AccordionSection>

                <AccordionSection title="Coupling" defaultOpen={true}>
                    <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
                        <LabelWithTooltip label="Ca (Afferent)" description={metricDescriptions.afferentCoupling} />
                        <div className="font-semibold tabular-nums text-right">
                            {couplingMetrics.afferentCoupling ?? 0}
                        </div>
                        <LabelWithTooltip label="Ce (Efferent)" description={metricDescriptions.efferentCoupling} />
                        <div className="font-semibold tabular-nums text-right">
                            {couplingMetrics.efferentCoupling ?? 0}
                        </div>
                        <LabelWithTooltip label="Instability" description={metricDescriptions.instability} />
                        <div className="font-semibold tabular-nums text-right">
                            {typeof couplingMetrics.instability === "number"
                                ? couplingMetrics.instability.toFixed(3)
                                : "0.000"}
                        </div>
                    </div>
                </AccordionSection>

                <AccordionSection
                    title="Cohesion"
                    badge={hasCohesionMetrics ? undefined : "N/A"}
                    defaultOpen={false}
                >
                    {hasCohesionMetrics ? (
                        <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
                            <LabelWithTooltip label="LCOM1" description={metricDescriptions.lackOfCohesion1} />
                            <div className="font-semibold tabular-nums text-right">
                                {cohesionMetrics.lackOfCohesion1 ?? "N/A"}
                            </div>
                            <LabelWithTooltip label="LCOM2" description={metricDescriptions.lackOfCohesion2} />
                            <div className="font-semibold tabular-nums text-right">
                                {cohesionMetrics.lackOfCohesion2 ?? "N/A"}
                            </div>
                            <LabelWithTooltip label="LCOM3" description={metricDescriptions.lackOfCohesion3} />
                            <div className="font-semibold tabular-nums text-right">
                                {cohesionMetrics.lackOfCohesion3 ?? "N/A"}
                            </div>
                            <LabelWithTooltip label="LCOM4" description={metricDescriptions.lackOfCohesion4} />
                            <div className="font-semibold tabular-nums text-right">
                                {cohesionMetrics.lackOfCohesion4 ?? "N/A"}
                            </div>
                            <LabelWithTooltip label="LCOM5" description={metricDescriptions.lackOfCohesion5} />
                            <div className="font-semibold tabular-nums text-right">
                                {typeof cohesionMetrics.lackOfCohesion5 === "number"
                                    ? cohesionMetrics.lackOfCohesion5.toFixed(3)
                                    : "N/A"}
                            </div>
                        </div>
                    ) : (
                        <div className="text-xs text-swamp-600 dark:text-swamp-400 italic">
                            Not applicable for this type
                        </div>
                    )}
                </AccordionSection>

                <AccordionSection
                    title="Dependencies"
                    badge={String(totalDeps)}
                    defaultOpen={true}
                >
                    <div className="space-y-3">
                        <div>
                            <div className="text-[11px] font-medium text-swamp-700 dark:text-swamp-300 mb-1.5">
                                Classes that depend on this ({dependentClasses.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {dependentClasses.length > 0 ? (
                                    dependentClasses.map((dep) => renderDepChip(dep, "incoming"))
                                ) : (
                                    <span className="text-[11px] text-swamp-500 dark:text-swamp-400 italic">None</span>
                                )}
                            </div>
                        </div>
                        <div>
                            <div className="text-[11px] font-medium text-swamp-700 dark:text-swamp-300 mb-1.5">
                                Depends on ({classDependencies.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {classDependencies.length > 0 ? (
                                    classDependencies.map((dep) => renderDepChip(dep, "outgoing"))
                                ) : (
                                    <span className="text-[11px] text-swamp-500 dark:text-swamp-400 italic">None</span>
                                )}
                            </div>
                        </div>
                    </div>
                </AccordionSection>
            </div>
        </aside>
    );
};

export default ProcessedClassInfoCard;
