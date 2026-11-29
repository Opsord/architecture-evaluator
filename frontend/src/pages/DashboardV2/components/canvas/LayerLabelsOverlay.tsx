import React from "react";

export interface LayerLabelItem {
    label: string;
    color?: string;
}

interface LayerLabelsOverlayProps {
    items: LayerLabelItem[];
    violationCount?: number | null;
    violationScopeLabel?: string | null;
}

const LayerLabelsOverlay: React.FC<LayerLabelsOverlayProps> = ({
    items,
    violationCount,
    violationScopeLabel,
}) => {
    if (items.length === 0 && violationCount == null) {
        return null;
    }

    const scopeSuffix = violationScopeLabel ? ` (${violationScopeLabel})` : "";

    return (
        <ul
            aria-label="Scene layers"
            className="pointer-events-auto absolute left-2 top-2 z-10 flex flex-col gap-1 max-w-[42%] max-h-[calc(100%-3.5rem)] overflow-y-auto pr-1"
        >
            {items.map((item) => (
                <li
                    key={item.label}
                    title={item.label}
                    className="flex items-center gap-1.5 bg-white/95 text-swamp-900 text-xs px-2 py-0.5 rounded shadow max-w-full"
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
            ))}
            {violationCount != null && (
                <li
                    aria-live="polite"
                    className={`text-xs font-semibold px-2 py-0.5 rounded shadow border truncate ${
                        violationCount > 0
                            ? "bg-red-50 text-red-700 border-red-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                >
                    {violationCount === 0
                        ? `0 outward violations${scopeSuffix}`
                        : `${violationCount} outward violation${violationCount === 1 ? "" : "s"}${scopeSuffix}`}
                </li>
            )}
        </ul>
    );
};

export default React.memo(LayerLabelsOverlay);
