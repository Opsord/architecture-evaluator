import React, { useMemo, useState } from "react";
import {
    FiArrowDown,
    FiArrowUp,
    FiArrowUpRight,
    FiBox,
    FiGitBranch,
    FiGitCommit,
    FiSearch,
} from "react-icons/fi";
import { useProjectContext } from "../../context/ProjectContext";
import { useNavigation } from "../../context/NavigationContext";
import { countProjectClasses } from "../../services/projectStorage";
import ProjectSwitcherPill from "../DashboardV2/components/hud/ProjectSwitcherPill";
import type { ProcessedClassInstance } from "../../types/ProcessedClassInstance";

type SortKey = "name" | "layer" | "loc" | "cc" | "instability" | "lcom5" | "ca" | "ce";

interface FlatClassRow {
    id: string;
    name: string;
    packageName: string;
    layer: string;
    bucket: string;
    loc: number;
    methods: number;
    cc: number;
    instability: number;
    lcom5: number | null;
    ca: number;
    ce: number;
    isPureDomain: boolean;
}

const LAYER_BUCKETS: { key: string; label: string; color: string }[] = [
    { key: "controllers", label: "Controllers", color: "#06deba" },
    { key: "services", label: "Services", color: "#20a8ac" },
    { key: "repositories", label: "Repositories", color: "#17848a" },
    { key: "entities", label: "Entities", color: "#39c6c8" },
    { key: "documents", label: "Documents", color: "#68e0de" },
    { key: "otherClasses", label: "Other", color: "#166a6f" },
    { key: "testClasses", label: "Tests", color: "#a0efeb" },
];

function buildClassId(unit: ProcessedClassInstance): string {
    const ci = unit.classInstance;
    const pkg = ci?.packageName?.trim();
    const name = ci?.name ?? "Unknown";
    return pkg && pkg !== "default" ? `${pkg}.${name}` : name;
}

function ccDotColor(cc: number): string {
    if (cc >= 41) return "bg-red-500";
    if (cc >= 21) return "bg-orange-400";
    if (cc >= 11) return "bg-yellow-400";
    return "bg-emerald-500";
}

const Metrics: React.FC = () => {
    const {
        projectData,
        rootProjectData,
        subProjects,
        selectedSubProjectIndex,
        activeProjectId,
        savedProjects,
        selectSavedProject,
        removeSavedProject,
    } = useProjectContext();
    const { setCurrentPage, openClassInDashboard } = useNavigation();

    const [search, setSearch] = useState("");
    const [layerFilter, setLayerFilter] = useState<string>("all");
    const [sortKey, setSortKey] = useState<SortKey>("cc");
    const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

    const { rows, bucketCounts, stats } = useMemo(() => {
        if (!projectData) {
            return {
                rows: [] as FlatClassRow[],
                bucketCounts: {} as Record<string, number>,
                stats: {
                    total: 0,
                    maxCC: 0,
                    avgCC: 0,
                    highInstability: 0,
                    pureDomain: 0,
                    totalLoc: 0,
                },
            };
        }

        const list: FlatClassRow[] = [];
        const counts: Record<string, number> = {};

        const addBucket = (bucketKey: string, items: ProcessedClassInstance[] | undefined) => {
            const arr = items ?? [];
            counts[bucketKey] = arr.length;
            for (const unit of arr) {
                const ci = unit.classInstance ?? {};
                const analysis = unit.classAnalysisInstance ?? {};
                const cc =
                    analysis.complexityMetrics?.maxMethodMcCabeCC ??
                    analysis.complexityMetrics?.approxMcCabeCC ??
                    0;
                const instability = analysis.couplingMetrics?.instability ?? 0;
                const lcom5 =
                    typeof analysis.cohesionMetrics?.lackOfCohesion5 === "number"
                        ? analysis.cohesionMetrics.lackOfCohesion5
                        : null;
                list.push({
                    id: buildClassId(unit),
                    name: ci.name ?? "Unknown",
                    packageName: ci.packageName && ci.packageName !== "default" ? ci.packageName : "",
                    layer: ci.layerAnnotation ?? "UNKNOWN",
                    bucket: bucketKey,
                    loc: analysis.programMetrics?.linesOfCode ?? ci.linesOfCode ?? 0,
                    methods: analysis.programMetrics?.numberOfMethods ?? ci.methods?.length ?? 0,
                    cc,
                    instability,
                    lcom5,
                    ca: analysis.couplingMetrics?.afferentCoupling ?? 0,
                    ce: analysis.couplingMetrics?.efferentCoupling ?? 0,
                    isPureDomain: !!analysis.architecturalSignals?.domainPure,
                });
            }
        };

        addBucket("controllers", projectData.controllers);
        addBucket("services", projectData.services);
        addBucket("repositories", projectData.repositories);
        addBucket("entities", projectData.entities);
        addBucket("documents", projectData.documents);
        addBucket("otherClasses", projectData.otherClasses);
        addBucket("testClasses", projectData.testClasses);

        const total = list.length;
        const maxCC = list.reduce((m, r) => Math.max(m, r.cc), 0);
        const avgCC = total > 0 ? list.reduce((sum, r) => sum + r.cc, 0) / total : 0;
        const highInstability = list.filter((r) => r.instability >= 0.7).length;
        const pureDomain = list.filter((r) => r.isPureDomain).length;
        const totalLoc = list.reduce((sum, r) => sum + r.loc, 0);

        return {
            rows: list,
            bucketCounts: counts,
            stats: { total, maxCC, avgCC, highInstability, pureDomain, totalLoc },
        };
    }, [projectData]);

    const filteredRows = useMemo(() => {
        const q = search.trim().toLowerCase();
        const filtered = rows.filter((r) => {
            if (layerFilter !== "all" && r.bucket !== layerFilter) {
                return false;
            }
            if (!q) return true;
            return (
                r.name.toLowerCase().includes(q) ||
                r.packageName.toLowerCase().includes(q) ||
                r.layer.toLowerCase().includes(q)
            );
        });

        filtered.sort((a, b) => {
            const mult = sortDir === "asc" ? 1 : -1;
            switch (sortKey) {
                case "name":
                    return a.name.localeCompare(b.name) * mult;
                case "layer":
                    return a.layer.localeCompare(b.layer) * mult;
                case "loc":
                    return (a.loc - b.loc) * mult;
                case "cc":
                    return (a.cc - b.cc) * mult;
                case "instability":
                    return (a.instability - b.instability) * mult;
                case "lcom5":
                    return ((a.lcom5 ?? -1) - (b.lcom5 ?? -1)) * mult;
                case "ca":
                    return (a.ca - b.ca) * mult;
                case "ce":
                    return (a.ce - b.ce) * mult;
            }
        });
        return filtered;
    }, [layerFilter, rows, search, sortDir, sortKey]);

    const toggleSort = (key: SortKey) => {
        if (sortKey === key) {
            setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        } else {
            setSortKey(key);
            setSortDir(key === "name" || key === "layer" ? "asc" : "desc");
        }
    };

    if (!projectData) {
        return (
            <div className="flex flex-1 items-center justify-center min-h-[60vh] px-4">
                <div className="bg-white/85 backdrop-blur-md border border-swamp-200 rounded-2xl shadow-sm p-8 max-w-md w-full text-center space-y-4">
                    <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary-dark">
                        ArchEv // Telemetry
                    </div>
                    <p className="text-swamp-950 font-bold text-base">No workspace loaded</p>
                    <p className="text-swamp-700 text-sm">
                        Select a saved project or analyze a Spring Boot repository to inspect its metrics report.
                    </p>
                    <button
                        type="button"
                        onClick={() => setCurrentPage("load")}
                        className="px-5 py-2.5 rounded-xl bg-swamp-950 text-white font-semibold text-sm hover:bg-primary-dark transition-colors cursor-pointer"
                    >
                        Open Projects
                    </button>
                </div>
            </div>
        );
    }

    const totalClasses = countProjectClasses(projectData);

    const renderSortIcon = (key: SortKey) => {
        if (sortKey !== key) return null;
        return sortDir === "asc" ? (
            <FiArrowUp className="w-3 h-3 inline ml-1 text-primary-dark" aria-hidden={true} />
        ) : (
            <FiArrowDown className="w-3 h-3 inline ml-1 text-primary-dark" aria-hidden={true} />
        );
    };

    return (
        <div className="w-full max-w-6xl mx-auto py-8 sm:py-12 px-5 sm:px-8 space-y-8">
            {/* Open Blueprint Header */}
            <header className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-swamp-200/90">
                <div className="space-y-2">
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-dark">
                        ArchEv // Telemetry Report
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-3xl font-extrabold tracking-tight text-swamp-950">
                            Metrics
                        </h1>
                        <ProjectSwitcherPill
                            projectName={
                                (subProjects?.length ?? 0) > 1 && rootProjectData
                                    ? `${rootProjectData.projectName} / ${
                                          projectData.rootPath && projectData.rootPath !== "."
                                              ? projectData.rootPath
                                              : projectData.projectName
                                      }`
                                    : projectData.projectName || "Untitled Project"
                            }
                            classCount={totalClasses}
                            language={projectData.language}
                            gitMetadata={projectData.gitMetadata ?? rootProjectData?.gitMetadata}
                            activeProjectId={activeProjectId}
                            selectedSubProjectIndex={selectedSubProjectIndex}
                            savedProjects={savedProjects}
                            onSelectProject={(id, subIdx) => void selectSavedProject(id, subIdx)}
                            onRemoveProject={(id) => void removeSavedProject(id)}
                            onAnalyzeNew={() => setCurrentPage("load")}
                            onOpenInstructions={() => setCurrentPage("instructions")}
                        />
                    </div>
                    {(projectData.gitMetadata ?? rootProjectData?.gitMetadata) && (() => {
                        const git = projectData.gitMetadata ?? rootProjectData?.gitMetadata;
                        if (!git?.branch && !git?.commitHash) return null;
                        return (
                            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-swamp-600">
                                {git.branch && (
                                    <span className="inline-flex items-center gap-1">
                                        <FiGitBranch className="w-3 h-3 text-primary-dark" aria-hidden={true} />
                                        {git.branch}
                                    </span>
                                )}
                                {git.commitHash && (
                                    <span className="inline-flex items-center gap-1">
                                        <FiGitCommit className="w-3 h-3" aria-hidden={true} />
                                        {git.commitHash}
                                    </span>
                                )}
                            </div>
                        );
                    })()}
                </div>

                <button
                    type="button"
                    onClick={() => setCurrentPage("dashboard")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-swamp-950 text-white font-semibold text-sm shadow-xs hover:bg-primary-dark transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                >
                    <FiBox className="w-4 h-4 text-bright-turquoise-300" aria-hidden={true} />
                    Open 3D Scene
                </button>
            </header>

            {/* Unified Horizontal Telemetry Strip (replaces generic SaaS KPI boxes) */}
            <section
                aria-label="Project summary telemetry"
                className="rounded-xl bg-white/80 backdrop-blur-md border border-swamp-200/80 shadow-xs grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-swamp-200/80"
            >
                <div className="px-5 py-4">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-swamp-600">
                        Classes / LOC
                    </div>
                    <div className="mt-1 flex items-baseline gap-2">
                        <span className="font-mono text-2xl font-bold text-swamp-950 tabular-nums">
                            {stats.total}
                        </span>
                        <span className="font-mono text-xs text-swamp-500 tabular-nums">
                            {stats.totalLoc.toLocaleString()} loc
                        </span>
                    </div>
                </div>

                <div className="px-5 py-4">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-swamp-600">
                        Max / Avg CC
                    </div>
                    <div className="mt-1 flex items-baseline gap-2">
                        <span className="font-mono text-2xl font-bold text-swamp-950 tabular-nums">
                            {stats.maxCC}
                        </span>
                        <span className="font-mono text-xs text-swamp-500 tabular-nums">
                            avg {stats.avgCC.toFixed(1)}
                        </span>
                    </div>
                </div>

                <div className="px-5 py-4">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-swamp-600">
                        Unstable (I ≥ 0.70)
                    </div>
                    <div className="mt-1 flex items-baseline gap-2">
                        <span className="font-mono text-2xl font-bold text-swamp-950 tabular-nums">
                            {stats.highInstability}
                        </span>
                        <span className="font-mono text-xs text-swamp-500 tabular-nums">
                            {stats.total > 0 ? Math.round((stats.highInstability / stats.total) * 100) : 0}%
                        </span>
                    </div>
                </div>

                <div className="px-5 py-4">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-swamp-600">
                        Pure Domain
                    </div>
                    <div className="mt-1 flex items-baseline gap-2">
                        <span className="font-mono text-2xl font-bold text-swamp-950 tabular-nums">
                            {stats.pureDomain}
                        </span>
                        <span className="font-mono text-xs text-swamp-500 tabular-nums">
                            0 framework imports
                        </span>
                    </div>
                </div>
            </section>

            {/* Layer Distribution & Filter Strip (open on canvas, no heavy card) */}
            <section className="space-y-3">
                <div className="h-1.5 w-full rounded-full bg-swamp-200/70 overflow-hidden flex">
                    {LAYER_BUCKETS.map((b) => {
                        const count = bucketCounts[b.key] ?? 0;
                        if (count === 0 || stats.total === 0) return null;
                        const pct = (count / stats.total) * 100;
                        return (
                            <div
                                key={b.key}
                                title={`${b.label}: ${count}`}
                                style={{ width: `${pct}%`, backgroundColor: b.color }}
                                className="h-full transition-all"
                            />
                        );
                    })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setLayerFilter("all")}
                            className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                                layerFilter === "all"
                                    ? "bg-swamp-950 text-white"
                                    : "bg-white/75 text-swamp-700 border border-swamp-200/80 hover:border-bright-turquoise-400"
                            }`}
                        >
                            ALL ({stats.total})
                        </button>
                        {LAYER_BUCKETS.map((b) => {
                            const count = bucketCounts[b.key] ?? 0;
                            if (count === 0) return null;
                            const active = layerFilter === b.key;
                            return (
                                <button
                                    key={b.key}
                                    type="button"
                                    onClick={() => setLayerFilter(active ? "all" : b.key)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                                        active
                                            ? "bg-swamp-950 text-white"
                                            : "bg-white/75 text-swamp-700 border border-swamp-200/80 hover:border-bright-turquoise-400"
                                    }`}
                                >
                                    <span
                                        className="w-2 h-2 rounded-full shrink-0"
                                        style={{ backgroundColor: b.color }}
                                    />
                                    {b.label} ({count})
                                </button>
                            );
                        })}
                    </div>

                    <div className="relative w-full sm:w-72">
                        <FiSearch
                            className="w-3.5 h-3.5 text-swamp-500 absolute left-3 top-1/2 -translate-y-1/2"
                            aria-hidden={true}
                        />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Filter class or package..."
                            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/85 border border-swamp-200/90 text-xs text-swamp-950 placeholder:text-swamp-500 focus:outline-none focus:ring-2 focus:ring-bright-turquoise-500 focus:bg-white"
                        />
                    </div>
                </div>
            </section>

            {/* Engineering Data Table */}
            <section className="rounded-xl bg-white/85 backdrop-blur-md border border-swamp-200/80 shadow-xs overflow-hidden">
                <div className="px-4 py-2.5 border-b border-swamp-100 flex items-center justify-between text-[11px] font-mono text-swamp-600 bg-swamp-50/40">
                    <span>
                        {filteredRows.length} / {stats.total} classes
                    </span>
                    <span>Click any row → inspect in 3D</span>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                        <thead>
                            <tr className="border-b border-swamp-200/70 font-mono text-[10px] font-semibold uppercase tracking-wider text-swamp-600 bg-white/60">
                                <th className="py-2.5 px-4">
                                    <button type="button" onClick={() => toggleSort("name")} className="cursor-pointer hover:text-swamp-950">
                                        Class {renderSortIcon("name")}
                                    </button>
                                </th>
                                <th className="py-2.5 px-3">
                                    <button type="button" onClick={() => toggleSort("layer")} className="cursor-pointer hover:text-swamp-950">
                                        Tier {renderSortIcon("layer")}
                                    </button>
                                </th>
                                <th className="py-2.5 px-3 text-right">
                                    <button type="button" onClick={() => toggleSort("cc")} className="cursor-pointer hover:text-swamp-950">
                                        CC {renderSortIcon("cc")}
                                    </button>
                                </th>
                                <th className="py-2.5 px-3 text-right">
                                    <button type="button" onClick={() => toggleSort("instability")} className="cursor-pointer hover:text-swamp-950">
                                        Instability {renderSortIcon("instability")}
                                    </button>
                                </th>
                                <th className="py-2.5 px-3 text-right">
                                    <button type="button" onClick={() => toggleSort("lcom5")} className="cursor-pointer hover:text-swamp-950">
                                        LCOM5 {renderSortIcon("lcom5")}
                                    </button>
                                </th>
                                <th className="py-2.5 px-3 text-right">
                                    <button type="button" onClick={() => toggleSort("loc")} className="cursor-pointer hover:text-swamp-950">
                                        LOC {renderSortIcon("loc")}
                                    </button>
                                </th>
                                <th className="py-2.5 px-4 text-right">
                                    <button type="button" onClick={() => toggleSort("ce")} className="cursor-pointer hover:text-swamp-950">
                                        Ca / Ce {renderSortIcon("ce")}
                                    </button>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-swamp-100">
                            {filteredRows.map((row) => (
                                <tr
                                    key={row.id}
                                    onClick={() => openClassInDashboard(row.id)}
                                    className="group hover:bg-bright-turquoise-50/60 transition-colors cursor-pointer"
                                >
                                    <td className="py-2.5 px-4 max-w-[280px] border-l-2 border-transparent group-hover:border-bright-turquoise-500">
                                        <div className="flex items-center gap-1.5">
                                            <span className="font-semibold text-swamp-950 truncate">
                                                {row.name}
                                            </span>
                                            <FiArrowUpRight
                                                className="w-3.5 h-3.5 text-primary-dark opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                                                aria-hidden={true}
                                            />
                                        </div>
                                        {row.packageName && (
                                            <div className="font-mono text-[10px] text-swamp-500 truncate">
                                                {row.packageName}
                                            </div>
                                        )}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-[10px] uppercase tracking-wide text-swamp-700">
                                        {row.layer}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-swamp-950">
                                        <span className="inline-flex items-center gap-1.5">
                                            <span className={`w-2 h-2 rounded-full ${ccDotColor(row.cc)}`} />
                                            {row.cc}
                                        </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-swamp-900">
                                        {row.instability.toFixed(2)}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-swamp-700">
                                        {row.lcom5 != null ? row.lcom5.toFixed(2) : "—"}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-swamp-800">
                                        {row.loc}
                                    </td>
                                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-swamp-700">
                                        {row.ca} / {row.ce}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
};

export default Metrics;
