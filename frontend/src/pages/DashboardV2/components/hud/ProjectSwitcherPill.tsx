import React, { useEffect, useRef, useState } from "react";
import {
    FiBookOpen,
    FiCheck,
    FiChevronDown,
    FiFolder,
    FiGitBranch,
    FiGitCommit,
    FiPlus,
    FiTrash2,
} from "react-icons/fi";
import { IS_DEMO_MODE } from "../../../../config/demo.ts";
import type { SavedProjectMeta } from "../../../../services/projectStorage.ts";
import type { GitMetadataDTO } from "../../../../types/GitMetadata.ts";
import type { ProjectLanguage } from "../../../../types/ProjectAnalysisInstance.ts";

const LANGUAGE_BADGE: Record<ProjectLanguage, string> = {
    JAVA: "Java",
    TYPESCRIPT: "TS",
    JAVASCRIPT: "JS",
};

function isSafeHttpUrl(url: string | undefined): url is string {
    if (!url) return false;
    try {
        const parsed = new URL(url);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

interface ProjectSwitcherPillProps {
    projectName: string;
    classCount: number;
    language?: ProjectLanguage;
    gitMetadata?: GitMetadataDTO;
    activeProjectId: string | null;
    selectedSubProjectIndex?: number;
    savedProjects: SavedProjectMeta[];
    onSelectProject: (id: string, subProjectIndex?: number) => void;
    onRemoveProject: (id: string) => void;
    onAnalyzeNew: () => void;
    onOpenInstructions: () => void;
}

const ProjectSwitcherPill: React.FC<ProjectSwitcherPillProps> = ({
    projectName,
    classCount,
    language,
    gitMetadata,
    activeProjectId,
    selectedSubProjectIndex = 0,
    savedProjects,
    onSelectProject,
    onRemoveProject,
    onAnalyzeNew,
    onOpenInstructions,
}) => {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!open) return;
        const handleOutsideClick = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setOpen(false);
            }
        };
        window.addEventListener("mousedown", handleOutsideClick);
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.removeEventListener("mousedown", handleOutsideClick);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    const langLabel = language ? LANGUAGE_BADGE[language] : null;
    const hasGitMeta = Boolean(gitMetadata?.branch || gitMetadata?.commitHash || gitMetadata?.repositoryUrl);

    return (
        <div ref={containerRef} className="relative pointer-events-auto">
            <button
                type="button"
                aria-expanded={open}
                aria-haspopup="listbox"
                onClick={() => setOpen((prev) => !prev)}
                className="group flex items-center gap-2 rounded-full bg-white/85 backdrop-blur-md pl-2.5 pr-3 py-1.5 shadow-md border border-bright-turquoise-200/90 hover:border-bright-turquoise-400 hover:bg-white/95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 max-w-[300px] sm:max-w-[360px]"
            >
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-swamp-950 text-bright-turquoise-300 shrink-0 shadow-xs">
                    <FiFolder className="w-3.5 h-3.5" aria-hidden={true} />
                </span>
                <span className="text-xs font-semibold text-swamp-900 truncate">
                    {projectName}
                </span>
                {langLabel && (
                    <span className="text-[10px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded-full bg-swamp-100 text-swamp-800 border border-swamp-200/80 shrink-0">
                        {langLabel}
                    </span>
                )}
                <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-bright-turquoise-100/80 text-bright-turquoise-900 border border-bright-turquoise-200/80 shrink-0 tabular-nums">
                    {classCount}
                </span>
                {IS_DEMO_MODE && (
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-swamp-100 text-primary-dark shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-bright-turquoise-500 animate-pulse" />
                        Demo
                    </span>
                )}
                <FiChevronDown
                    className={`w-3.5 h-3.5 text-swamp-600 shrink-0 transition-transform duration-150 ${
                        open ? "rotate-180 text-primary-dark" : ""
                    }`}
                    aria-hidden={true}
                />
            </button>

            {open && (
                <div
                    role="dialog"
                    aria-label="Saved projects"
                    className="absolute left-0 top-full mt-2 w-80 rounded-2xl bg-white/95 backdrop-blur-lg shadow-xl border border-bright-turquoise-200/90 overflow-hidden z-30"
                >
                    <div className="px-3.5 py-2.5 border-b border-swamp-100 flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-swamp-700">
                            Saved Projects ({savedProjects.length})
                        </span>
                        {IS_DEMO_MODE && (
                            <button
                                type="button"
                                onClick={() => {
                                    setOpen(false);
                                    onOpenInstructions();
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-dark hover:text-bright-turquoise-700 cursor-pointer"
                            >
                                <FiBookOpen className="w-3 h-3" aria-hidden={true} />
                                Guide
                            </button>
                        )}
                    </div>

                    {hasGitMeta && (
                        <div className="px-3.5 py-2 border-b border-swamp-100 bg-swamp-50/60 flex flex-wrap items-center gap-2 text-[11px] text-swamp-700">
                            {gitMetadata?.branch && (
                                <span className="inline-flex items-center gap-1 font-mono font-medium text-swamp-800">
                                    <FiGitBranch className="w-3 h-3 text-primary-dark" aria-hidden={true} />
                                    {gitMetadata.branch}
                                </span>
                            )}
                            {gitMetadata?.commitHash && (
                                <span className="inline-flex items-center gap-1 font-mono text-swamp-600">
                                    <FiGitCommit className="w-3 h-3" aria-hidden={true} />
                                    {gitMetadata.commitHash}
                                </span>
                            )}
                            {gitMetadata?.repositoryUrl &&
                                (isSafeHttpUrl(gitMetadata.repositoryUrl) ? (
                                    <a
                                        href={gitMetadata.repositoryUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-mono text-primary-dark hover:underline truncate max-w-full"
                                    >
                                        {gitMetadata.repositoryUrl.replace(/^https?:\/\//, "")}
                                    </a>
                                ) : (
                                    <span className="font-mono text-swamp-600 truncate max-w-full">
                                        {gitMetadata.repositoryUrl}
                                    </span>
                                ))}
                        </div>
                    )}

                    <ul role="listbox" className="max-h-72 overflow-y-auto p-1.5 space-y-1">
                        {savedProjects.map((project) => {
                            const isActive = project.id === activeProjectId;
                            const hasSubs = Boolean(project.subProjects && project.subProjects.length > 1);
                            const projectLang = project.language ? LANGUAGE_BADGE[project.language] : null;

                            if (hasSubs && project.subProjects) {
                                return (
                                    <li
                                        key={project.id}
                                        className={`rounded-xl p-1.5 transition-colors ${
                                            isActive
                                                ? "bg-bright-turquoise-50/50 ring-1 ring-bright-turquoise-200/80"
                                                : "bg-swamp-50/40"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-1 px-2 py-1">
                                            <div className="min-w-0 flex items-center gap-1.5">
                                                <FiFolder className="w-3.5 h-3.5 text-primary-dark shrink-0" aria-hidden={true} />
                                                <span className="text-xs font-bold text-swamp-950 truncate">
                                                    {project.name}
                                                </span>
                                                <span className="font-mono text-[10px] text-swamp-500 shrink-0">
                                                    ({project.subProjects.length})
                                                </span>
                                            </div>
                                            {savedProjects.length > 1 && (
                                                <button
                                                    type="button"
                                                    aria-label={`Remove ${project.name}`}
                                                    title={`Remove ${project.name}`}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onRemoveProject(project.id);
                                                    }}
                                                    className="p-1 rounded-lg text-swamp-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                                >
                                                    <FiTrash2 className="w-3.5 h-3.5" aria-hidden={true} />
                                                </button>
                                            )}
                                        </div>
                                        <div className="mt-0.5 pl-3 space-y-0.5 border-l-2 border-swamp-200/80 ml-3">
                                            {project.subProjects.map((sub, idx) => {
                                                const isSubActive = isActive && selectedSubProjectIndex === idx;
                                                const subLabel =
                                                    sub.rootPath && sub.rootPath !== "." ? sub.rootPath : sub.name;
                                                const subLang = sub.language ? LANGUAGE_BADGE[sub.language] : null;
                                                return (
                                                    <button
                                                        key={`${project.id}-${subLabel}-${idx}`}
                                                        type="button"
                                                        role="option"
                                                        aria-selected={isSubActive}
                                                        onClick={() => {
                                                            onSelectProject(project.id, idx);
                                                            setOpen(false);
                                                        }}
                                                        className={`w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer ${
                                                            isSubActive
                                                                ? "bg-bright-turquoise-100/80 text-swamp-950 font-semibold"
                                                                : "text-swamp-800 hover:bg-white/80"
                                                        }`}
                                                    >
                                                        <span
                                                            className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 ${
                                                                isSubActive
                                                                    ? "bg-bright-turquoise-500 text-white"
                                                                    : "border border-swamp-300"
                                                            }`}
                                                        >
                                                            {isSubActive && (
                                                                <FiCheck className="w-2.5 h-2.5" aria-hidden={true} />
                                                            )}
                                                        </span>
                                                        <span className="text-xs truncate flex-1">{subLabel}</span>
                                                        {subLang && (
                                                            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-white/80 text-swamp-700 border border-swamp-200/80 shrink-0">
                                                                {subLang}
                                                            </span>
                                                        )}
                                                        <span className="font-mono text-[10px] text-swamp-600 tabular-nums shrink-0">
                                                            {sub.classCount}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </li>
                                );
                            }

                            return (
                                <li key={project.id} className="group flex items-center gap-1">
                                    <button
                                        type="button"
                                        role="option"
                                        aria-selected={isActive}
                                        onClick={() => {
                                            onSelectProject(project.id);
                                            setOpen(false);
                                        }}
                                        className={`flex-1 min-w-0 flex items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                            isActive
                                                ? "bg-bright-turquoise-50 text-swamp-950 ring-1 ring-bright-turquoise-300/80"
                                                : "text-swamp-800 hover:bg-swamp-50"
                                        }`}
                                    >
                                        <span
                                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                                isActive
                                                    ? "bg-bright-turquoise-500 text-white"
                                                    : "border border-swamp-200"
                                            }`}
                                        >
                                            {isActive && <FiCheck className="w-2.5 h-2.5" aria-hidden={true} />}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-xs font-semibold truncate flex items-center gap-1.5">
                                                <span className="truncate">{project.name}</span>
                                                {projectLang && (
                                                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-swamp-100 text-swamp-700 shrink-0">
                                                        {projectLang}
                                                    </span>
                                                )}
                                                {project.isSample && (
                                                    <span className="text-[10px] font-medium px-1.5 py-0.2 rounded-full bg-swamp-100 text-swamp-700 shrink-0">
                                                        Sample
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-[11px] text-swamp-600">
                                                {project.classCount}{" "}
                                                {project.classCount === 1 ? "class" : "classes"}
                                            </div>
                                        </div>
                                    </button>
                                    {savedProjects.length > 1 && (
                                        <button
                                            type="button"
                                            aria-label={`Remove ${project.name}`}
                                            title={`Remove ${project.name}`}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onRemoveProject(project.id);
                                            }}
                                            className="p-1.5 rounded-lg text-swamp-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer opacity-70 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                                        >
                                            <FiTrash2 className="w-3.5 h-3.5" aria-hidden={true} />
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>

                    <div className="p-1.5 border-t border-swamp-100 bg-swamp-50/50">
                        <button
                            type="button"
                            onClick={() => {
                                setOpen(false);
                                onAnalyzeNew();
                            }}
                            className="w-full flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white bg-swamp-950 hover:bg-primary-dark shadow-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                        >
                            <FiPlus className="w-3.5 h-3.5" aria-hidden={true} />
                            {IS_DEMO_MODE ? "Run Locally" : "Analyze New Project"}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default React.memo(ProjectSwitcherPill);
