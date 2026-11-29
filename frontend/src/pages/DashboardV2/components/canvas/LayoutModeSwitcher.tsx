import React from "react";
import { LAYOUT_REGISTRY } from "./layouts/index.ts";
import type { ModuleOption, SceneLayoutMode } from "./layouts/types.ts";
import type { LineVisibilityMode } from "./agrupators/DependencyLinesLayer.tsx";

interface LayoutModeSwitcherProps {
    mode: SceneLayoutMode;
    onChange: (mode: SceneLayoutMode) => void;
    lineVisibility: LineVisibilityMode;
    onLineVisibilityChange: (mode: LineVisibilityMode) => void;
    availableModules?: ModuleOption[];
    selectedModule?: string | null;
    onSelectedModuleChange?: (moduleKey: string | null) => void;
}

const LINE_OPTIONS: { value: LineVisibilityMode; label: string; title: string; concentricOnly?: boolean }[] = [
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
        title: "Show only outward dependency violations until a class is selected",
        concentricOnly: true,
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
    availableModules = [],
    selectedModule = null,
    onSelectedModuleChange,
}) => {
    const visibleLineOptions = LINE_OPTIONS.filter(
        (opt) => !opt.concentricOnly || mode === "concentric",
    );
    const showModuleFilter =
        mode === "concentric" && availableModules.length >= 2 && !!onSelectedModuleChange;

    return (
        <div className="absolute right-2 top-2 z-10 flex max-w-[54%] flex-col items-end gap-1.5">
            <div
                role="group"
                aria-label="3D layout mode"
                className="flex flex-wrap items-center justify-end gap-1 rounded-lg bg-white/95 p-1 shadow border border-gray-border/80"
            >
                <span className="px-1.5 text-[11px] font-medium text-gray-500 select-none">
                    View
                </span>
                {LAYOUT_REGISTRY.map((option) => {
                    const isActive = mode === option.id;
                    return (
                        <button
                            key={option.id}
                            type="button"
                            title={option.title}
                            aria-pressed={isActive}
                            onClick={() => onChange(option.id)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-swamp-500 ${
                                isActive
                                    ? "bg-swamp-600 text-white shadow-xs"
                                    : "text-swamp-900 hover:bg-swamp-100"
                            }`}
                        >
                            {option.label}
                        </button>
                    );
                })}
            </div>

            <div
                role="group"
                aria-label="Dependency lines visibility"
                className="flex items-center gap-1 rounded-lg bg-white/95 p-1 shadow border border-gray-border/80"
            >
                <span className="px-1.5 text-[11px] font-medium text-gray-500 select-none">
                    Lines
                </span>
                {visibleLineOptions.map((option) => {
                    const isActive = lineVisibility === option.value;
                    return (
                        <button
                            key={option.value}
                            type="button"
                            title={option.title}
                            aria-pressed={isActive}
                            onClick={() => onLineVisibilityChange(option.value)}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-swamp-500 ${
                                isActive
                                    ? "bg-swamp-600 text-white shadow-xs"
                                    : "text-swamp-900 hover:bg-swamp-100"
                            }`}
                        >
                            {option.label}
                        </button>
                    );
                })}
            </div>

            {showModuleFilter && (
                <div className="flex items-center gap-1.5 rounded-lg bg-white/95 px-2 py-1 shadow border border-gray-border/80">
                    <label
                        htmlFor="hexagonal-module-filter"
                        className="text-[11px] font-medium text-gray-500 select-none"
                    >
                        Module
                    </label>
                    <select
                        id="hexagonal-module-filter"
                        aria-label="Filter hexagonal view by module"
                        value={selectedModule ?? ""}
                        onChange={(e) => onSelectedModuleChange(e.target.value || null)}
                        className="max-w-[180px] rounded-md border border-gray-border/70 bg-white px-2 py-0.5 text-[11px] font-medium text-swamp-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-swamp-500 cursor-pointer"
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
    );
};

export default React.memo(LayoutModeSwitcher);
