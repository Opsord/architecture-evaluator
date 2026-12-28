import React, { useMemo } from "react";
import {
    FiArrowRight,
    FiArrowUpRight,
    FiBarChart2,
    FiBookOpen,
    FiBox,
    FiPlus,
    FiTerminal,
} from "react-icons/fi";
import { useNavigation } from "../../context/NavigationContext";
import { useProjectContext } from "../../context/ProjectContext";
import { IS_DEMO_MODE, REPO_URL } from "../../config/demo";
import type { ProcessedClassInstance } from "../../types/ProcessedClassInstance";

function getClassId(unit: ProcessedClassInstance): string {
    const ci = unit.classInstance;
    const pkg = ci?.packageName?.trim();
    const name = ci?.name ?? "Unknown";
    return pkg && pkg !== "default" ? `${pkg}.${name}` : name;
}

const Home: React.FC = () => {
    const { setCurrentPage, openClassInDashboard } = useNavigation();
    const { projectData, savedProjects, activeProjectId, selectSavedProject } =
        useProjectContext();

    const recentProjects = savedProjects.slice(0, 5);

    const activeSnapshot = useMemo(() => {
        if (!projectData) return null;
        const all: ProcessedClassInstance[] = [
            ...(projectData.controllers ?? []),
            ...(projectData.services ?? []),
            ...(projectData.repositories ?? []),
            ...(projectData.entities ?? []),
            ...(projectData.documents ?? []),
            ...(projectData.otherClasses ?? []),
            ...(projectData.testClasses ?? []),
        ];

        let hotspot: { id: string; name: string; cc: number; layer: string } | null = null;
        for (const unit of all) {
            const cc =
                unit.classAnalysisInstance?.complexityMetrics?.maxMethodMcCabeCC ??
                unit.classAnalysisInstance?.complexityMetrics?.approxMcCabeCC ??
                0;
            if (!hotspot || cc > hotspot.cc) {
                hotspot = {
                    id: getClassId(unit),
                    name: unit.classInstance?.name ?? "Unknown",
                    cc,
                    layer: unit.classInstance?.layerAnnotation ?? "UNKNOWN",
                };
            }
        }

        return {
            name: projectData.projectName || "Untitled Project",
            total: all.length,
            tiers: [
                { label: "Controllers", count: projectData.controllers?.length ?? 0 },
                { label: "Services", count: projectData.services?.length ?? 0 },
                { label: "Repositories", count: projectData.repositories?.length ?? 0 },
                { label: "Entities", count: projectData.entities?.length ?? 0 },
            ],
            hotspot,
        };
    }, [projectData]);

    const handleOpenProject = async (id: string) => {
        await selectSavedProject(id);
        setCurrentPage("dashboard");
    };

    return (
        <div className="relative w-full min-h-full flex-1 flex flex-col">
            <div className="w-full max-w-5xl mx-auto flex-1 flex flex-col justify-between py-10 sm:py-14 px-5 sm:px-8 gap-12">
                <div className="space-y-12">
                {/* Identity Header — open on the blueprint canvas, no marketing box */}
                <header className="flex flex-col sm:flex-row items-start sm:items-center gap-7 sm:gap-9 pb-10 border-b border-swamp-200/90 dark:border-swamp-800/90">
                    {/* Prominent ArchEv Icon with subtle architectural registration ticks */}
                    <div className="relative shrink-0 p-3">
                        <span aria-hidden="true" className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-bright-turquoise-500 dark:border-bright-turquoise-400" />
                        <span aria-hidden="true" className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-bright-turquoise-500 dark:border-bright-turquoise-400" />
                        <span aria-hidden="true" className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-bright-turquoise-500 dark:border-bright-turquoise-400" />
                        <span aria-hidden="true" className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-bright-turquoise-500 dark:border-bright-turquoise-400" />
                        <div className="rounded-2xl bg-white/90 dark:bg-swamp-900/85 backdrop-blur-sm p-3 shadow-lg shadow-swamp-900/5 border border-bright-turquoise-200/80 dark:border-swamp-700/80">
                            <img
                                src={`${import.meta.env.BASE_URL}archev-icon.svg`}
                                alt="ArchEv"
                                width={104}
                                height={104}
                                className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-sm"
                            />
                        </div>
                    </div>

                    <div className="flex-1 space-y-4">
                        <div className="space-y-1.5">
                            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-dark dark:text-bright-turquoise-400">
                                ArchEv // Spring Boot Architecture Cartography
                            </div>
                            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-swamp-950 dark:text-swamp-50 leading-tight">
                                Architecture Evaluator
                            </h1>
                            <p className="text-sm sm:text-base text-swamp-700 dark:text-swamp-200 max-w-xl leading-relaxed">
                                Static AST analysis and 3D spatial inspection for Java &amp; Spring Boot codebases.
                                Measure complexity, cohesion, coupling, and hexagonal boundaries.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <button
                                type="button"
                                onClick={() => setCurrentPage("dashboard")}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 text-sm font-semibold shadow-sm hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-swamp-950"
                            >
                                <FiBox className="w-4 h-4 text-bright-turquoise-300 dark:text-swamp-950" aria-hidden={true} />
                                {IS_DEMO_MODE ? "Open 3D Demo" : "Open 3D Scene"}
                                <FiArrowRight className="w-4 h-4" aria-hidden={true} />
                            </button>

                            <button
                                type="button"
                                onClick={() => setCurrentPage("load")}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/90 dark:bg-swamp-900/80 text-swamp-900 dark:text-swamp-100 text-sm font-semibold border border-swamp-200 dark:border-swamp-700 hover:border-bright-turquoise-400 hover:bg-bright-turquoise-50/70 dark:hover:bg-swamp-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                            >
                                {IS_DEMO_MODE ? (
                                    <>
                                        <FiTerminal className="w-4 h-4 text-primary-dark dark:text-bright-turquoise-400" aria-hidden={true} />
                                        Run Locally
                                    </>
                                ) : (
                                    <>
                                        <FiPlus className="w-4 h-4 text-primary-dark dark:text-bright-turquoise-400" aria-hidden={true} />
                                        New Analysis
                                    </>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => setCurrentPage("metrics")}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-transparent text-swamp-800 dark:text-swamp-200 text-sm font-semibold hover:bg-white/70 dark:hover:bg-swamp-900/70 hover:text-primary-dark dark:hover:text-bright-turquoise-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                            >
                                <FiBarChart2 className="w-4 h-4 text-primary-dark dark:text-bright-turquoise-400" aria-hidden={true} />
                                Metrics
                            </button>
                        </div>
                    </div>
                </header>

                {/* Two-column Workbench: Recent Projects + Active Telemetry */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    {/* Left: Recent Workspaces */}
                    <div className="lg:col-span-7 space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-swamp-700 dark:text-swamp-300">
                                Workspaces ({savedProjects.length})
                            </h2>
                            <button
                                type="button"
                                onClick={() => setCurrentPage("load")}
                                className="text-xs font-semibold text-primary-dark dark:text-bright-turquoise-400 hover:underline cursor-pointer"
                            >
                                Manage all
                            </button>
                        </div>

                        {recentProjects.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-swamp-300/80 dark:border-swamp-700 bg-white/60 dark:bg-swamp-900/50 p-6 text-sm text-swamp-700 dark:text-swamp-200">
                                No projects analyzed yet.{" "}
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage("load")}
                                    className="font-semibold text-primary-dark dark:text-bright-turquoise-400 hover:underline cursor-pointer"
                                >
                                    Load a Spring Boot repository
                                </button>{" "}
                                to begin.
                            </div>
                        ) : (
                            <div className="rounded-2xl bg-white/80 dark:bg-swamp-900/75 backdrop-blur-md border border-swamp-200/80 dark:border-swamp-800 divide-y divide-swamp-100 dark:divide-swamp-800/80 overflow-hidden shadow-xs">
                                {recentProjects.map((project) => {
                                    const isActive = project.id === activeProjectId;
                                    return (
                                        <button
                                            key={project.id}
                                            type="button"
                                            onClick={() => void handleOpenProject(project.id)}
                                            className="group w-full flex items-center justify-between gap-4 px-4 py-3 text-left hover:bg-bright-turquoise-50/70 dark:hover:bg-swamp-800/70 transition-colors cursor-pointer"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span
                                                    aria-hidden="true"
                                                    className={`w-1.5 h-6 rounded-full shrink-0 ${
                                                        isActive
                                                            ? "bg-bright-turquoise-500 dark:bg-bright-turquoise-400"
                                                            : "bg-swamp-200 dark:bg-swamp-700 group-hover:bg-primary"
                                                    }`}
                                                />
                                                <div className="min-w-0">
                                                    <div className="text-sm font-semibold text-swamp-950 dark:text-swamp-50 truncate flex items-center gap-2">
                                                        <span className="truncate">{project.name}</span>
                                                        {project.isSample && (
                                                            <span className="font-mono text-[10px] uppercase px-1.5 py-0.2 rounded bg-swamp-100 dark:bg-swamp-800 text-swamp-700 dark:text-swamp-200 shrink-0">
                                                                sample
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-3 shrink-0">
                                                <span className="font-mono text-xs text-swamp-600 dark:text-swamp-300 tabular-nums">
                                                    {project.classCount} cls
                                                </span>
                                                <FiArrowRight
                                                    className="w-4 h-4 text-swamp-400 group-hover:text-primary-dark dark:group-hover:text-bright-turquoise-400 group-hover:translate-x-0.5 transition-all"
                                                    aria-hidden={true}
                                                />
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Right: Active Project Telemetry */}
                    <div className="lg:col-span-5 space-y-3">
                        <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-swamp-700 dark:text-swamp-300">
                            Active Snapshot
                        </h2>

                        {activeSnapshot ? (
                            <div className="rounded-2xl bg-white/80 dark:bg-swamp-900/75 backdrop-blur-md border border-swamp-200/80 dark:border-swamp-800 p-5 space-y-4 shadow-xs">
                                <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-swamp-100 dark:border-swamp-800/80">
                                    <span className="text-sm font-bold text-swamp-950 dark:text-swamp-50 truncate">
                                        {activeSnapshot.name}
                                    </span>
                                    <span className="font-mono text-xs font-semibold text-primary-dark dark:text-bright-turquoise-400 tabular-nums shrink-0">
                                        {activeSnapshot.total} classes
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                                    {activeSnapshot.tiers.map((tier) => (
                                        <div key={tier.label} className="flex items-center justify-between">
                                            <span className="text-swamp-600 dark:text-swamp-300">{tier.label}</span>
                                            <span className="font-mono font-semibold text-swamp-950 dark:text-swamp-50 tabular-nums">
                                                {tier.count}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                {activeSnapshot.hotspot && (
                                    <div className="pt-3 border-t border-swamp-100 dark:border-swamp-800/80 flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="font-mono text-[10px] uppercase tracking-wider text-swamp-500 dark:text-swamp-400">
                                                Highest Complexity
                                            </div>
                                            <div className="text-xs font-semibold text-swamp-950 dark:text-swamp-50 truncate">
                                                {activeSnapshot.hotspot.name}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => openClassInDashboard(activeSnapshot.hotspot!.id)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-bright-turquoise-50 dark:bg-bright-turquoise-950/70 text-primary-dark dark:text-bright-turquoise-300 border border-bright-turquoise-200 dark:border-bright-turquoise-800 font-mono text-xs font-semibold hover:bg-bright-turquoise-100 dark:hover:bg-bright-turquoise-900/70 transition-colors cursor-pointer shrink-0"
                                        >
                                            CC {activeSnapshot.hotspot.cc}
                                            <FiArrowUpRight className="w-3.5 h-3.5" aria-hidden={true} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="rounded-2xl bg-white/70 dark:bg-swamp-900/60 border border-swamp-200/80 dark:border-swamp-800 p-5 space-y-2 text-xs text-swamp-700 dark:text-swamp-200 leading-relaxed">
                                <div className="font-mono text-[11px] font-semibold text-primary-dark dark:text-bright-turquoise-400">
                                    01 / Load · 02 / Inspect
                                </div>
                                <p>
                                    Upload a Spring Boot ZIP archive or pass a GitHub URL in Projects to generate
                                    interactive 3D views and maintainability reports.
                                </p>
                            </div>
                        )}
                    </div>
                </section>
                </div>

                {/* Quiet Footer Hairline */}
                <footer className="pt-6 border-t border-swamp-200/80 dark:border-swamp-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-swamp-600 dark:text-swamp-300">
                    <div className="flex items-center gap-4">
                        <button
                            type="button"
                            onClick={() => setCurrentPage("instructions")}
                            className="inline-flex items-center gap-1.5 font-medium hover:text-primary-dark dark:hover:text-bright-turquoise-300 transition-colors cursor-pointer"
                        >
                            <FiBookOpen className="w-3.5 h-3.5" aria-hidden={true} />
                            Documentation &amp; Visual Guide
                        </button>
                        <a
                            href={REPO_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium hover:text-primary-dark dark:hover:text-bright-turquoise-300 transition-colors"
                        >
                            GitHub
                            <FiArrowUpRight className="w-3.5 h-3.5" aria-hidden={true} />
                        </a>
                    </div>
                    <span className="font-mono text-[11px] text-swamp-500 dark:text-swamp-400">
                        3 views · Layers · Hexagonal · Code City
                    </span>
                </footer>
            </div>
        </div>
    );
};

export default Home;
