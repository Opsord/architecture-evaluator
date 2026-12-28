import React, { useEffect, useRef, useState } from "react";
import { FiRefreshCw, FiSearch, FiSliders } from "react-icons/fi";
import { LAYOUT_REGISTRY } from "./layouts/index.ts";
import type { ModuleOption, SceneLayoutMode } from "./layouts/types.ts";
import type { LineVisibilityMode } from "./agrupators/DependencyLinesLayer.tsx";

interface LayoutModeSwitcherProps {
    mode: SceneLayoutMode;
    onChange: (mode: SceneLayoutMode) => void;
    lineVisibility: LineVisibilityMode;
    onLineVisibilityChange: (mode: LineVisibilityMode) => void;
    vibrationEnabled: boolean;
    onVibrationChange: (enabled: boolean) => void;
    availableModules?: ModuleOption[];
    selectedModule?: string | null;
    onSelectedModuleChange?: (moduleKey: string | null) => void;
    onOpenSearch: () => void;
    onResetCamera: () => void;
}

const LINE_OPTIONS: { value: LineVisibilityMode; label: string; title: string; violationsOnly?: boolean }[] = [
    {
        value: "auto",
        label: "Auto",
        title: "Shows all lines on small graphs; avoids clutter on large graphs",
    },
    {
        value: "all",
        label: "All",
        title: "Always show all dependency lines",
    },
    {
        value: "violations",
        label: "Violations",
        title: "Show only architectural dependency violations until a class is selected",
        violationsOnly: true,
    },
    {
        value: "focus",
        label: "Selected",
        title: "Show dependency lines only for the selected class",
    },
];

const LayoutModeSwitcher: React.FC<LayoutModeSwitcherProps> = ({
    mode,
    onChange,
    lineVisibility,
    onLineVisibilityChange,
    vibrationEnabled,
    onVibrationChange,
    availableModules = [],
    selectedModule = null,
    onSelectedModuleChange,
    onOpenSearch,
    onResetCamera,
}) => {
    const [optionsOpen, setOptionsOpen] = useState(false);
    const popoverRef = useRef<HTMLDivElement | null>(null);

    const visibleLineOptions = LINE_OPTIONS.filter(
        (opt) => !opt.violationsOnly || mode === "concentric" || mode === "layers",
    );
    const showModuleFilter = availableModules.length >= 2 && !!onSelectedModuleChange;

    const hasCustomDisplayOptions =
        lineVisibility !== "auto" || !!selectedModule || !vibrationEnabled;

    useEffect(() => {
        if (!optionsOpen) return;
        const handleOutside = (event: MouseEvent) => {
            if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
                setOptionsOpen(false);
            }
        };
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setOptionsOpen(false);
            }
        };
        window.addEventListener("mousedown", handleOutside);
        window.addEventListener("keydown", handleKey);
        return () => {
            window.removeEventListener("mousedown", handleOutside);
            window.removeEventListener("keydown", handleKey);
        };
    }, [optionsOpen]);

    return (
        <div className="pointer-events-auto relative flex items-center gap-1 rounded-full bg-white/88 dark:bg-swamp-950/88 backdrop-blur-md p-1.5 shadow-lg border border-bright-turquoise-200/90 dark:border-swamp-700/90">
            {/* Layout mode segmented pills */}
            <div role="group" aria-label="3D layout mode" className="flex items-center gap-0.5">
                {LAYOUT_REGISTRY.map((option) => {
                    const isActive = mode === option.id;
                    return (
                        <button
                            key={option.id}
                            type="button"
                            title={option.title}
                            aria-pressed={isActive}
                            onClick={() => onChange(option.id)}
                            className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 ${
                                isActive
                                    ? "bg-swamp-950 text-white shadow-xs dark:bg-bright-turquoise-400 dark:text-swamp-950"
                                    : "text-swamp-800 dark:text-swamp-200 hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900 hover:text-swamp-950 dark:hover:text-white"
                            }`}
                        >
                            {option.label}
                        </button>
                    );
                })}
            </div>

            <span aria-hidden="true" className="h-4 w-px bg-bright-turquoise-200/80 dark:bg-swamp-700 mx-0.5" />

            {/* Display options popover trigger */}
            <div ref={popoverRef} className="relative">
                <button
                    type="button"
                    aria-expanded={optionsOpen}
                    aria-label="Display options"
                    title="Display options (Lines, Vibration, Module)"
                    onClick={() => setOptionsOpen((prev) => !prev)}
                    className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 ${
                        optionsOpen
                            ? "bg-bright-turquoise-100 dark:bg-bright-turquoise-950 text-swamp-950 dark:text-bright-turquoise-200"
                            : "text-swamp-800 dark:text-swamp-200 hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900"
                    }`}
                >
                    <FiSliders className="w-3.5 h-3.5 text-primary-dark dark:text-bright-turquoise-400" aria-hidden={true} />
                    <span className="hidden sm:inline">Display</span>
                    {hasCustomDisplayOptions && (
                        <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-bright-turquoise-500 dark:bg-bright-turquoise-400"
                        />
                    )}
                </button>

                {optionsOpen && (
                    <div
                        role="dialog"
                        aria-label="Scene display options"
                        className="absolute right-0 top-full mt-2.5 w-72 rounded-2xl bg-white/95 dark:bg-swamp-950/95 backdrop-blur-lg p-3.5 shadow-xl border border-bright-turquoise-200/90 dark:border-swamp-700 space-y-3.5 z-30"
                    >
                        {/* Dependency lines */}
                        <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-swamp-700 dark:text-swamp-300 mb-1.5">
                                Dependency Lines
                            </div>
                            <div
                                role="group"
                                aria-label="Dependency lines visibility"
                                className="grid grid-cols-2 gap-1 bg-swamp-50/80 dark:bg-swamp-900/80 p-1 rounded-xl border border-swamp-100 dark:border-swamp-800"
                            >
                                {visibleLineOptions.map((option) => {
                                    const isActive = lineVisibility === option.value;
                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            title={option.title}
                                            aria-pressed={isActive}
                                            onClick={() => onLineVisibilityChange(option.value)}
                                            className={`px-2 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 ${
                                                isActive
                                                    ? "bg-primary-dark dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 shadow-xs"
                                                    : "text-swamp-800 dark:text-swamp-200 hover:bg-white dark:hover:bg-swamp-800"
                                            }`}
                                        >
                                            {option.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Vibration toggle */}
                        <div className="flex items-center justify-between pt-1 border-t border-swamp-100 dark:border-swamp-800">
                            <div>
                                <div className="text-xs font-semibold text-swamp-900 dark:text-swamp-50">
                                    Instability Vibration
                                </div>
                                <div className="text-[11px] text-swamp-600 dark:text-swamp-400">
                                    Animate unstable classes
                                </div>
                            </div>
                            <label htmlFor="vibration-toggle" className="relative inline-flex items-center cursor-pointer">
                                <span className="sr-only">Instability Vibration</span>
                                <input
                                    type="checkbox"
                                    role="switch"
                                    aria-checked={vibrationEnabled}
                                    id="vibration-toggle"
                                    checked={vibrationEnabled}
                                    onChange={(e) => onVibrationChange(e.target.checked)}
                                    className="peer sr-only"
                                />
                                <div
                                    className={`w-9 h-5 rounded-full transition-colors duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-bright-turquoise-500 peer-focus-visible:ring-offset-2 ${
                                        vibrationEnabled ? "bg-bright-turquoise-500 dark:bg-bright-turquoise-400" : "bg-swamp-200 dark:bg-swamp-700"
                                    }`}
                                />
                                <div
                                    className={`absolute left-0.5 top-0.5 bg-white dark:bg-swamp-950 w-4 h-4 rounded-full shadow-xs transition-transform duration-200 ${
                                        vibrationEnabled ? "translate-x-4" : ""
                                    }`}
                                />
                            </label>
                        </div>

                        {/* Module filter */}
                        {showModuleFilter && (
                            <div className="pt-2 border-t border-swamp-100 dark:border-swamp-800">
                                <label
                                    htmlFor="scene-module-filter"
                                    className="block text-[11px] font-semibold uppercase tracking-wider text-swamp-700 dark:text-swamp-300 mb-1.5"
                                >
                                    Module Filter
                                </label>
                                <select
                                    id="scene-module-filter"
                                    aria-label="Filter 3D view by module"
                                    value={selectedModule ?? ""}
                                    onChange={(e) => onSelectedModuleChange(e.target.value || null)}
                                    className="w-full rounded-xl border border-bright-turquoise-200 dark:border-swamp-700 bg-white dark:bg-swamp-900 px-2.5 py-1.5 text-xs font-medium text-swamp-900 dark:text-swamp-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 cursor-pointer"
                                >
                                    <option value="">All modules ({availableModules.length})</option>
                                    {availableModules.map((mod) => (
                                        <option key={mod.key} value={mod.key}>
                                            {mod.label} ({mod.count})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <span aria-hidden="true" className="h-4 w-px bg-bright-turquoise-200/80 dark:bg-swamp-700 mx-0.5" />

            {/* Quick Search (Ctrl+K) */}
            <button
                type="button"
                onClick={onOpenSearch}
                title="Search classes (Ctrl+K)"
                aria-label="Search classes"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium text-swamp-800 dark:text-swamp-200 hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900 hover:text-swamp-950 dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
            >
                <FiSearch className="w-3.5 h-3.5 text-primary-dark dark:text-bright-turquoise-400" aria-hidden={true} />
                <kbd className="hidden md:inline-block text-[10px] font-semibold text-swamp-600 dark:text-swamp-300 bg-swamp-50 dark:bg-swamp-900 border border-swamp-200/80 dark:border-swamp-700 rounded px-1 py-0.2">
                    Ctrl K
                </kbd>
            </button>

            {/* Reset Camera */}
            <button
                type="button"
                onClick={onResetCamera}
                title="Reset camera view"
                aria-label="Reset camera view"
                className="inline-flex items-center justify-center w-7 h-7 rounded-full text-swamp-700 dark:text-swamp-200 hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900 hover:text-primary-dark dark:hover:text-bright-turquoise-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
            >
                <FiRefreshCw className="w-3.5 h-3.5" aria-hidden={true} />
            </button>
        </div>
    );
};

export default React.memo(LayoutModeSwitcher);
