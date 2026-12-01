import React, { useEffect, useRef, useState } from "react";
import { FiBookOpen, FiCheck, FiChevronDown, FiFolder, FiPlus, FiTrash2 } from "react-icons/fi";
import { IS_DEMO_MODE } from "../../../../config/demo.ts";
import type { SavedProjectMeta } from "../../../../services/projectStorage.ts";

interface ProjectSwitcherPillProps {
    projectName: string;
    classCount: number;
    activeProjectId: string | null;
    savedProjects: SavedProjectMeta[];
    onSelectProject: (id: string) => void;
    onRemoveProject: (id: string) => void;
    onAnalyzeNew: () => void;
    onOpenInstructions: () => void;
}

const ProjectSwitcherPill: React.FC<ProjectSwitcherPillProps> = ({
    projectName,
    classCount,
    activeProjectId,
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

    return (
        <div ref={containerRef} className="relative pointer-events-auto">
            <button
                type="button"
                aria-expanded={open}
                aria-haspopup="listbox"
                onClick={() => setOpen((prev) => !prev)}
                className="group flex items-center gap-2 rounded-full bg-white/85 backdrop-blur-md pl-2.5 pr-3 py-1.5 shadow-md border border-bright-turquoise-200/90 hover:border-bright-turquoise-400 hover:bg-white/95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 max-w-[260px] sm:max-w-[300px]"
            >
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-swamp-950 text-bright-turquoise-300 shrink-0 shadow-xs">
                    <FiFolder className="w-3.5 h-3.5" aria-hidden={true} />
                </span>
                <span className="text-xs font-semibold text-swamp-900 truncate">
                    {projectName}
                </span>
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
                    className="absolute left-0 top-full mt-2 w-72 rounded-2xl bg-white/92 backdrop-blur-lg shadow-xl border border-bright-turquoise-200/90 overflow-hidden z-30"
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

                    <ul role="listbox" className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
                        {savedProjects.map((project) => {
                            const isActive = project.id === activeProjectId;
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
