import React, { useEffect, useState } from "react";
import {
    FiArrowUpRight,
    FiBarChart2,
    FiBox,
    FiChevronDown,
    FiGitBranch,
    FiGitCommit,
    FiPlus,
    FiTerminal,
    FiTrash2,
} from "react-icons/fi";
import { IS_DEMO_MODE, REPO_URL } from "../../config/demo";
import { useAnalysisContext } from "../../context/AnalysisContext";
import type { AnalysisSourceType } from "../../context/AnalysisContext";
import { useNavigation } from "../../context/NavigationContext";
import { useProjectContext } from "../../context/ProjectContext";
import type { ProjectLanguage } from "../../types/ProjectAnalysisInstance";
import UploadForm from "./components/UploadForm";
import FolderForm from "./components/FolderForm";
import GitHubForm from "./components/GitHubForm";
import OptionSelector from "./components/OptionSelector";
import AnalysisProgressPanel from "./components/AnalysisProgressPanel";
import type { ProjectSourceOption } from "./components/OptionSelector";

const LANGUAGE_BADGE: Record<ProjectLanguage, string> = {
    JAVA: "Java",
    TYPESCRIPT: "TypeScript",
    JAVASCRIPT: "JavaScript",
};

function formatDate(timestamp: number): string {
    try {
        return new Intl.DateTimeFormat(undefined, {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        }).format(new Date(timestamp));
    } catch {
        return "";
    }
}

const ProjectLoad: React.FC = () => {
    const { setCurrentPage } = useNavigation();
    const {
        savedProjects,
        activeProjectId,
        selectedSubProjectIndex,
        selectSavedProject,
        removeSavedProject,
    } = useProjectContext();

    const {
        isRunning: isAnalyzing,
        phase,
        source,
        label,
        progress,
        detail,
        cancelAnalysis,
        clearError,
        setProgressPanelVisible,
    } = useAnalysisContext();

    const mapSourceToTab = (src: AnalysisSourceType | null): ProjectSourceOption => {
        if (src === "github") return "github";
        if (src === "folder-web" || src === "folder-desktop") return "folder";
        return "zip";
    };

    const [activeTab, setActiveTab] = useState<ProjectSourceOption>(() =>
        mapSourceToTab(source),
    );
    const [showNewAnalysis, setShowNewAnalysis] = useState<boolean>(
        () => savedProjects.length === 0 || isAnalyzing,
    );

    const showProgressPanel = Boolean(
        source && (isAnalyzing || phase === "completed"),
    );

    useEffect(() => {
        if (source) {
            setActiveTab(mapSourceToTab(source));
        }
    }, [source]);

    useEffect(() => {
        setProgressPanelVisible(showNewAnalysis && !IS_DEMO_MODE);
        return () => {
            setProgressPanelVisible(false);
        };
    }, [showNewAnalysis, setProgressPanelVisible]);

    const handleTabChange = (nextTab: ProjectSourceOption) => {
        if (nextTab !== activeTab) {
            clearError();
            setActiveTab(nextTab);
        }
    };

    const handleOpenIn = async (
        id: string,
        target: "dashboard" | "metrics",
        subProjectIndex?: number,
    ) => {
        if (typeof subProjectIndex === "number") {
            await selectSavedProject(id, subProjectIndex);
        } else {
            await selectSavedProject(id);
        }
        setCurrentPage(target);
    };

    return (
        <div className="w-full max-w-5xl mx-auto py-8 sm:py-12 px-5 sm:px-8 space-y-8">
            {/* Open Blueprint Header */}
            <header className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-swamp-200/90 dark:border-swamp-800/90">
                <div className="space-y-1.5">
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-dark dark:text-bright-turquoise-400">
                        ArchEv // Workspaces
                    </div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-swamp-950 dark:text-swamp-50">
                        Projects
                    </h1>
                    <p className="text-sm text-swamp-700 dark:text-swamp-200">
                        Switch between locally saved analyses or inspect a new Java or Node/TypeScript codebase.
                    </p>
                </div>

                <button
                    type="button"
                    aria-expanded={showNewAnalysis}
                    onClick={() => setShowNewAnalysis((prev) => !prev)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 font-semibold text-sm shadow-xs hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                >
                    {IS_DEMO_MODE ? (
                        <FiTerminal className="w-4 h-4 text-bright-turquoise-300 dark:text-swamp-950" aria-hidden={true} />
                    ) : (
                        <FiPlus className="w-4 h-4 text-bright-turquoise-300 dark:text-swamp-950" aria-hidden={true} />
                    )}
                    <span>{IS_DEMO_MODE ? "Run Locally" : "New Analysis"}</span>
                    <FiChevronDown
                        className={`w-4 h-4 transition-transform duration-150 ${
                            showNewAnalysis ? "rotate-180" : ""
                        }`}
                        aria-hidden={true}
                    />
                </button>
            </header>

            {/* Collapsible New Analysis Drafting Panel */}
            {(showNewAnalysis || isAnalyzing) && (
                <section
                    hidden={!showNewAnalysis}
                    className={`rounded-xl bg-white/85 dark:bg-swamp-900/75 backdrop-blur-md border border-swamp-200/90 dark:border-swamp-800 shadow-xs p-6 animate-fadeIn${
                        showNewAnalysis ? "" : " hidden"
                    }`}
                >
                    {IS_DEMO_MODE ? (
                        <div className="space-y-4">
                            <div className="space-y-1">
                                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-dark dark:text-bright-turquoise-400">
                                    Local Backend Setup
                                </div>
                                <h2 className="text-base font-bold text-swamp-950 dark:text-swamp-50">
                                    Analyze your own projects locally
                                </h2>
                                <p className="text-sm text-swamp-700 dark:text-swamp-200 leading-relaxed max-w-2xl">
                                    Static demo mode runs without the AST analysis backend. Start the full stack with Docker Compose or the Desktop app to analyze archives, local folders, or GitHub repositories.
                                </p>
                            </div>

                            <pre className="bg-swamp-950 text-bright-turquoise-100 rounded-xl p-4 font-mono text-xs sm:text-sm overflow-x-auto border border-swamp-800">
                                <code>{`git clone ${REPO_URL}.git\ncd architecture-evaluator\ndocker compose up --build`}</code>
                            </pre>

                            <div className="flex flex-wrap gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage("dashboard")}
                                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 font-semibold text-xs hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 transition-colors cursor-pointer"
                                >
                                    <FiBox className="w-3.5 h-3.5 text-bright-turquoise-300 dark:text-swamp-950" aria-hidden={true} />
                                    Explore Sample 3D
                                </button>
                                <a
                                    href={REPO_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-swamp-950/80 text-swamp-900 dark:text-swamp-100 font-semibold text-xs border border-swamp-200 dark:border-swamp-700 hover:border-bright-turquoise-400 transition-colors"
                                >
                                    View on GitHub
                                    <FiArrowUpRight className="w-3.5 h-3.5" aria-hidden={true} />
                                </a>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                            <div className="rounded-xl bg-swamp-50/50 dark:bg-swamp-950/60 border border-swamp-100 dark:border-swamp-800 p-5 flex flex-col justify-center">
                                <OptionSelector
                                    value={activeTab}
                                    onChange={handleTabChange}
                                    disabled={isAnalyzing}
                                />
                            </div>
                            <div className="rounded-xl bg-white dark:bg-swamp-950/80 border border-swamp-100 dark:border-swamp-800 p-5 flex flex-col justify-center">
                                {showProgressPanel && source && (
                                    <AnalysisProgressPanel
                                        source={source}
                                        label={label}
                                        phase={phase}
                                        progress={progress}
                                        detail={detail}
                                        onCancel={() => void cancelAnalysis()}
                                    />
                                )}
                                <div
                                    hidden={showProgressPanel}
                                    className={showProgressPanel ? "hidden" : undefined}
                                >
                                    {activeTab === "zip" && <UploadForm />}
                                    {activeTab === "folder" && <FolderForm />}
                                    {activeTab === "github" && <GitHubForm />}
                                </div>
                            </div>
                        </div>
                    )}
                </section>
            )}

            {/* Structured Saved Workspaces List */}
            <section className="space-y-3">
                <div className="flex items-center justify-between">
                    <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-swamp-700 dark:text-swamp-300">
                        Saved Workspaces ({savedProjects.length})
                    </h2>
                    <span className="font-mono text-[11px] text-swamp-500 dark:text-swamp-400">
                        Stored locally in IndexedDB
                    </span>
                </div>

                {savedProjects.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-swamp-300 dark:border-swamp-700 bg-white/60 dark:bg-swamp-900/50 p-8 text-center space-y-1.5">
                        <p className="text-sm font-semibold text-swamp-900 dark:text-swamp-100">No saved workspaces</p>
                        <p className="text-xs text-swamp-600 dark:text-swamp-300">
                            Upload an archive, pick a local folder, or enter a GitHub repository URL above to start.
                        </p>
                    </div>
                ) : (
                    <div className="rounded-xl bg-white/85 dark:bg-swamp-900/75 backdrop-blur-md border border-swamp-200/80 dark:border-swamp-800 divide-y divide-swamp-100 dark:divide-swamp-800/80 overflow-hidden shadow-xs">
                        {savedProjects.map((project) => {
                            const isActive = project.id === activeProjectId;
                            const hasSubs = Boolean(project.subProjects && project.subProjects.length > 1);
                            const langLabel = project.language ? LANGUAGE_BADGE[project.language] : null;
                            const git = project.gitMetadata;

                            return (
                                <div key={project.id} className="transition-colors">
                                    <div className="group flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 px-4 py-3.5 hover:bg-bright-turquoise-50/40 dark:hover:bg-swamp-800/50 transition-colors">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span
                                                aria-hidden="true"
                                                className={`w-1.5 h-8 rounded-full shrink-0 ${
                                                    isActive
                                                        ? "bg-bright-turquoise-500 dark:bg-bright-turquoise-400"
                                                        : "bg-swamp-200 dark:bg-swamp-700 group-hover:bg-primary"
                                                }`}
                                            />
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h3 className="text-sm font-bold text-swamp-950 dark:text-swamp-50 truncate">
                                                        {project.name}
                                                    </h3>
                                                    {!hasSubs && langLabel && (
                                                        <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-swamp-100 dark:bg-swamp-800 text-swamp-800 dark:text-swamp-200 shrink-0">
                                                            {langLabel}
                                                        </span>
                                                    )}
                                                    {hasSubs && project.subProjects && (
                                                        <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-swamp-100 dark:bg-swamp-800 text-swamp-700 dark:text-swamp-200 shrink-0">
                                                            {project.subProjects.length} projects
                                                        </span>
                                                    )}
                                                    {isActive && (
                                                        <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-bright-turquoise-100 dark:bg-bright-turquoise-950 text-bright-turquoise-900 dark:text-bright-turquoise-300 shrink-0">
                                                            active
                                                        </span>
                                                    )}
                                                    {project.isSample && (
                                                        <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-swamp-100 dark:bg-swamp-800 text-swamp-700 dark:text-swamp-200 shrink-0">
                                                            sample
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="font-mono text-[11px] text-swamp-500 dark:text-swamp-400 flex flex-wrap items-center gap-2 mt-0.5 tabular-nums">
                                                    <span>{project.classCount} classes</span>
                                                    <span aria-hidden="true">·</span>
                                                    <span>{formatDate(project.savedAt)}</span>
                                                    {git?.branch && (
                                                        <>
                                                            <span aria-hidden="true">·</span>
                                                            <span className="inline-flex items-center gap-1 text-swamp-700 dark:text-swamp-200">
                                                                <FiGitBranch className="w-3 h-3 text-primary-dark dark:text-bright-turquoise-400" aria-hidden={true} />
                                                                {git.branch}
                                                            </span>
                                                        </>
                                                    )}
                                                    {git?.commitHash && (
                                                        <span className="inline-flex items-center gap-1 text-swamp-600 dark:text-swamp-300">
                                                            <FiGitCommit className="w-3 h-3" aria-hidden={true} />
                                                            {git.commitHash}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            {!hasSubs && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleOpenIn(project.id, "dashboard")}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 text-xs font-semibold hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 transition-colors cursor-pointer"
                                                    >
                                                        <FiBox className="w-3.5 h-3.5 text-bright-turquoise-300 dark:text-swamp-950" aria-hidden={true} />
                                                        3D Scene
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleOpenIn(project.id, "metrics")}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-swamp-950/80 text-swamp-900 dark:text-swamp-100 text-xs font-semibold border border-swamp-200 dark:border-swamp-700 hover:border-bright-turquoise-400 hover:bg-bright-turquoise-50/70 dark:hover:bg-swamp-800 transition-colors cursor-pointer"
                                                    >
                                                        <FiBarChart2 className="w-3.5 h-3.5 text-primary-dark dark:text-bright-turquoise-400" aria-hidden={true} />
                                                        Metrics
                                                    </button>
                                                </>
                                            )}
                                            {savedProjects.length > 1 && (
                                                <button
                                                    type="button"
                                                    aria-label={`Remove ${project.name}`}
                                                    title={`Remove ${project.name}`}
                                                    onClick={() => void removeSavedProject(project.id)}
                                                    className="p-1.5 rounded-lg text-swamp-400 hover:text-red-600 dark:hover:text-rose-300 hover:bg-red-50 dark:hover:bg-rose-950/60 transition-colors cursor-pointer"
                                                >
                                                    <FiTrash2 className="w-4 h-4" aria-hidden={true} />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {hasSubs && project.subProjects && (
                                        <div className="py-3 pr-4 pl-9 space-y-1.5 bg-swamp-50/35 dark:bg-swamp-950/45 border-t border-swamp-100/70 dark:border-swamp-800/80">
                                            {project.subProjects.map((sub, idx) => {
                                                const isSubActive = isActive && selectedSubProjectIndex === idx;
                                                const subLabel =
                                                    sub.rootPath && sub.rootPath !== "." ? sub.rootPath : sub.name;
                                                const subLang = sub.language ? LANGUAGE_BADGE[sub.language] : null;
                                                return (
                                                    <div
                                                        key={`${project.id}-${subLabel}-${idx}`}
                                                        className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3 py-2 rounded-lg border transition-colors ${
                                                            isSubActive
                                                                ? "bg-bright-turquoise-50/70 dark:bg-bright-turquoise-950/50 border-bright-turquoise-300/80 dark:border-bright-turquoise-700/80"
                                                                : "bg-white/80 dark:bg-swamp-900/80 border-swamp-200/70 dark:border-swamp-800 hover:border-bright-turquoise-300 dark:hover:border-bright-turquoise-600"
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <span
                                                                aria-hidden="true"
                                                                className={`w-1.5 h-5 rounded-full shrink-0 ${
                                                                    isSubActive
                                                                        ? "bg-bright-turquoise-500 dark:bg-bright-turquoise-400"
                                                                        : "bg-swamp-200 dark:bg-swamp-700"
                                                                }`}
                                                            />
                                                            <span className="text-xs font-bold text-swamp-950 dark:text-swamp-50 truncate">
                                                                {subLabel}
                                                            </span>
                                                            {subLang && (
                                                                <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-swamp-100 dark:bg-swamp-800 text-swamp-800 dark:text-swamp-200 shrink-0">
                                                                    {subLang}
                                                                </span>
                                                            )}
                                                            <span className="font-mono text-[11px] text-swamp-500 dark:text-swamp-400 tabular-nums shrink-0">
                                                                {sub.classCount} classes
                                                            </span>
                                                        </div>

                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    void handleOpenIn(project.id, "dashboard", idx)
                                                                }
                                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 text-xs font-semibold hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 transition-colors cursor-pointer"
                                                            >
                                                                <FiBox className="w-3 h-3 text-bright-turquoise-300 dark:text-swamp-950" aria-hidden={true} />
                                                                3D Scene
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    void handleOpenIn(project.id, "metrics", idx)
                                                                }
                                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-swamp-950/80 text-swamp-900 dark:text-swamp-100 text-xs font-semibold border border-swamp-200 dark:border-swamp-700 hover:border-bright-turquoise-400 hover:bg-bright-turquoise-50/70 dark:hover:bg-swamp-800 transition-colors cursor-pointer"
                                                            >
                                                                <FiBarChart2 className="w-3 h-3 text-primary-dark dark:text-bright-turquoise-400" aria-hidden={true} />
                                                                Metrics
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>
        </div>
    );
};

export default ProjectLoad;
