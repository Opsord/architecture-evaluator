import React, { useState } from "react";
import { FiChevronDown, FiLayers } from "react-icons/fi";

export interface LayerLabelItem {
    key?: string;
    label: string;
    color?: string;
}

interface LayerLabelsOverlayProps {
    items: LayerLabelItem[];
    violationCount?: number | null;
    violationScopeLabel?: string | null;
    hoveredItemKey?: string | null;
    onItemHover?: (key: string | null) => void;
}

const LayerLabelsOverlay: React.FC<LayerLabelsOverlayProps> = ({
    items,
    violationCount,
    violationScopeLabel,
    hoveredItemKey = null,
    onItemHover,
}) => {
    const [expanded, setExpanded] = useState(false);

    if (items.length === 0 && violationCount == null) {
        return null;
    }

    const scopeSuffix = violationScopeLabel ? ` (${violationScopeLabel})` : "";

    return (
        <div className="pointer-events-auto flex flex-col items-start gap-1.5 max-w-[260px]">
            <div className="flex flex-wrap items-center gap-1.5">
                {items.length > 0 && (
                    <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setExpanded((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/85 backdrop-blur-md px-2.5 py-1 text-xs font-medium text-swamp-900 shadow-sm border border-bright-turquoise-200/80 hover:border-bright-turquoise-400 hover:bg-white/95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                    >
                        <FiLayers className="w-3.5 h-3.5 text-primary-dark" aria-hidden={true} />
                        <span>Layers</span>
                        <span className="text-[11px] font-semibold text-bright-turquoise-800 bg-bright-turquoise-100/80 px-1.5 rounded-full tabular-nums">
                            {items.length}
                        </span>
                        <FiChevronDown
                            className={`w-3 h-3 text-swamp-600 transition-transform duration-150 ${
                                expanded ? "rotate-180" : ""
                            }`}
                            aria-hidden={true}
                        />
                    </button>
                )}

                {violationCount != null && (
                    <span
                        aria-live="polite"
                        className={`inline-flex items-center text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-sm border backdrop-blur-md ${
                            violationCount > 0
                                ? "bg-red-50/95 text-red-700 border-red-200"
                                : "bg-emerald-50/95 text-emerald-700 border-emerald-200"
                        }`}
                    >
                        {violationCount === 0
                            ? `0 violations${scopeSuffix}`
                            : `${violationCount} violation${violationCount === 1 ? "" : "s"}${scopeSuffix}`}
                    </span>
                )}
            </div>

            {expanded && items.length > 0 && (
                <ul
                    aria-label="Scene layers"
                    className="w-full max-h-64 overflow-y-auto rounded-2xl bg-white/90 backdrop-blur-lg p-2 shadow-lg border border-bright-turquoise-200/90 space-y-1"
                >
                    {items.map((item) => {
                        const isItemHovered = Boolean(item.key && hoveredItemKey === item.key);
                        return (
                            <li
                                key={item.key ?? item.label}
                                title={item.label}
                                onMouseEnter={() => item.key && onItemHover?.(item.key)}
                                onMouseLeave={() => item.key && onItemHover?.(null)}
                                className={`flex items-center gap-2 text-swamp-900 text-xs px-2 py-1 rounded-lg transition-colors ${
                                    isItemHovered
                                        ? "bg-bright-turquoise-100/90 font-semibold"
                                        : "bg-swamp-50/60"
                                } ${item.key ? "cursor-pointer" : ""}`}
                            >
                                {item.color && (
                                    <span
                                        aria-hidden="true"
                                        className="inline-block w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                                        style={{ backgroundColor: item.color }}
                                    />
                                )}
                                <span className="truncate">{item.label}</span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
};

export default React.memo(LayerLabelsOverlay);
