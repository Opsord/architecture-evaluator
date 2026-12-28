import React, { useState } from "react";
import { FiChevronDown, FiX } from "react-icons/fi";
import { CC_SCALE, SELECTION_COLORS } from "../../../../config/visualTokens.ts";
import { useTheme } from "../../../../context/ThemeContext.tsx";

const lineLegend = [
    {
        label: "Outgoing",
        sublabel: "Selected depends on another",
        color: SELECTION_COLORS.outgoing,
    },
    {
        label: "Incoming",
        sublabel: "Another depends on selected",
        color: SELECTION_COLORS.incoming,
    },
    {
        label: "Dependency",
        sublabel: "Background curve or Code City district road",
        color: SELECTION_COLORS.edgeDefault,
    },
    {
        label: "Violation",
        sublabel: "Outward ring (Hexagonal) / Reverse tier (Layers). External dependencies appear only in the report.",
        color: SELECTION_COLORS.violation,
    },
];

interface LegendSectionProps {
    title: string;
    defaultOpen?: boolean;
    children: React.ReactNode;
}

const LegendSection: React.FC<LegendSectionProps> = ({
    title,
    defaultOpen = false,
    children,
}) => {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <div className="rounded-xl bg-swamp-50/60 dark:bg-swamp-900/70 border border-swamp-100 dark:border-swamp-800 overflow-hidden">
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((prev) => !prev)}
                className="w-full flex items-center justify-between px-3 py-2 text-left text-xs font-semibold text-primary-dark dark:text-bright-turquoise-400 hover:bg-bright-turquoise-50/70 dark:hover:bg-swamp-800/70 transition-colors cursor-pointer"
            >
                <span>{title}</span>
                <FiChevronDown
                    className={`w-3.5 h-3.5 text-swamp-600 dark:text-swamp-300 transition-transform duration-150 ${
                        open ? "rotate-180" : ""
                    }`}
                    aria-hidden={true}
                />
            </button>
            {open && <div className="px-3 pb-3 pt-1 border-t border-swamp-100/80 dark:border-swamp-800">{children}</div>}
        </div>
    );
};

interface DashboardLegendProps {
    onClose?: () => void;
}

const DashboardLegend: React.FC<DashboardLegendProps> = ({ onClose }) => {
    const { resolvedTheme } = useTheme();
    const isDark = resolvedTheme === "dark";

    const lineItems = lineLegend.map((item) =>
        item.label === "Dependency" && isDark
            ? { ...item, color: SELECTION_COLORS.edgeDefaultDark }
            : item,
    );

    return (
    <div className="w-72 max-h-[70vh] flex flex-col rounded-2xl bg-white/92 dark:bg-swamp-950/95 backdrop-blur-xl shadow-xl border border-bright-turquoise-200/90 dark:border-swamp-700 overflow-hidden text-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-swamp-100 dark:border-swamp-800">
            <span className="text-xs font-bold uppercase tracking-wider text-swamp-900 dark:text-swamp-50">
                Visual Legend
            </span>
            {onClose && (
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close legend"
                    className="p-1 rounded-lg text-swamp-500 dark:text-swamp-400 hover:text-swamp-900 dark:hover:text-white hover:bg-swamp-50 dark:hover:bg-swamp-800 transition-colors cursor-pointer"
                >
                    <FiX className="w-3.5 h-3.5" aria-hidden={true} />
                </button>
            )}
        </div>

        <div className="p-2.5 space-y-2 overflow-y-auto">
            {/* Cyclomatic Complexity */}
            <LegendSection title="Color · Cyclomatic Complexity" defaultOpen={true}>
                <div className="grid grid-cols-2 gap-2 pt-1">
                    {CC_SCALE.map((tier) => (
                        <div key={tier.key} className="flex items-center gap-2">
                            <span
                                className="w-4 h-3 rounded border border-black/15 dark:border-white/20 shrink-0"
                                style={{ backgroundColor: tier.hex }}
                            />
                            <span className="text-swamp-900 dark:text-swamp-100 font-medium">
                                {tier.shortLabel}{" "}
                                <span className="text-swamp-600 dark:text-swamp-400 font-mono">({tier.range})</span>
                            </span>
                        </div>
                    ))}
                </div>
            </LegendSection>

            {/* Selection States */}
            <LegendSection title="Selection & Focus" defaultOpen={true}>
                <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="flex items-center gap-2">
                        <span
                            className="w-3.5 h-2.5 rounded-xs border border-swamp-200 dark:border-swamp-700 shrink-0"
                            style={{ background: SELECTION_COLORS.selected }}
                        />
                        <span className="text-swamp-900 dark:text-swamp-100 font-medium">Selected</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <span
                            className="w-3.5 h-2.5 rounded-xs border border-swamp-200 dark:border-swamp-700 shrink-0"
                            style={{
                                background: isDark
                                    ? SELECTION_COLORS.dimmedSwatchDark
                                    : SELECTION_COLORS.dimmedSwatch,
                            }}
                        />
                        <span className="text-swamp-900 dark:text-swamp-100 font-medium">Dimmed</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <span
                            className="w-3.5 h-2.5 rounded-xs border border-swamp-200 dark:border-swamp-700 shrink-0"
                            style={{ background: SELECTION_COLORS.outgoing }}
                        />
                        <span className="text-swamp-900 dark:text-swamp-100 font-medium">Dependency</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <span
                            className="w-3.5 h-2.5 rounded-xs border border-swamp-200 dark:border-swamp-700 shrink-0"
                            style={{ background: SELECTION_COLORS.incoming }}
                        />
                        <span className="text-swamp-900 dark:text-swamp-100 font-medium">Dependent</span>
                    </div>
                </div>
            </LegendSection>

            {/* Dependency Lines */}
            <LegendSection title="Dependency Lines" defaultOpen={false}>
                <div className="space-y-1.5 pt-1">
                    {lineItems.map(({ label, sublabel, color }) => (
                        <div key={label} className="flex items-start gap-2">
                            <span
                                className="mt-1.5 w-4 h-0.5 rounded-full shrink-0"
                                style={{ backgroundColor: color }}
                            />
                            <div className="leading-tight">
                                <span className="font-semibold text-swamp-900 dark:text-swamp-100">{label}</span>
                                <span className="text-swamp-600 dark:text-swamp-400"> — {sublabel}</span>
                            </div>
                        </div>
                    ))}
                </div>
            </LegendSection>

            {/* Shape & Java Type */}
            <LegendSection title="Shape & Java Type Pattern" defaultOpen={false}>
                <div className="space-y-2.5 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                        <div className="flex items-center gap-2">
                            <span className="w-5 h-3 bg-primary rounded border border-primary-dark shrink-0" />
                            <span className="text-swamp-800 dark:text-swamp-200">High cohesion</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="w-5 h-3 bg-primary rounded border border-primary-dark transform skew-x-12 skew-y-3 shrink-0" />
                            <span className="text-swamp-800 dark:text-swamp-200">Low cohesion</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-swamp-100 dark:border-swamp-800">
                        <div className="flex items-center gap-1.5">
                            <span className="w-5 h-3.5 bg-[#2ec4b6] rounded border border-primary-dark shrink-0" />
                            <span className="text-[11px] text-swamp-800 dark:text-swamp-200">Class</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span
                                className="w-5 h-3.5 rounded border border-swamp-900 shrink-0"
                                style={{
                                    backgroundImage:
                                        "repeating-linear-gradient(-45deg, #2ec4b6 0px, #2ec4b6 3px, #0b3d3a 3px, #0b3d3a 6px)",
                                }}
                            />
                            <span className="text-[11px] text-swamp-800 dark:text-swamp-200">Interface</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span
                                className="w-5 h-3.5 rounded border border-swamp-900 shrink-0"
                                style={{
                                    backgroundColor: "#2ec4b6",
                                    backgroundImage: "radial-gradient(#0b3d3a 1.3px, transparent 1.3px)",
                                    backgroundSize: "5px 5px",
                                }}
                            />
                            <span className="text-[11px] text-swamp-800 dark:text-swamp-200">Abstract</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span
                                className="w-5 h-3.5 rounded border border-swamp-900 shrink-0 flex items-center justify-center"
                                style={{
                                    backgroundColor: "#2ec4b6",
                                    boxShadow: "inset 0 0 0 1.5px #0b3d3a",
                                }}
                            >
                                <span className="w-2 h-1 border border-[#0b3d3a]" />
                            </span>
                            <span className="text-[11px] text-swamp-800 dark:text-swamp-200">Record</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span
                                className="w-5 h-3.5 rounded border border-swamp-900 shrink-0"
                                style={{
                                    backgroundImage:
                                        "repeating-linear-gradient(0deg, #2ec4b6 0px, #2ec4b6 2px, #0b3d3a 2px, #0b3d3a 4px)",
                                }}
                            />
                            <span className="text-[11px] text-swamp-800 dark:text-swamp-200">Enum</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded border border-swamp-900 shrink-0" aria-hidden="true">
                                <rect width="24" height="16" fill="#2ec4b6" />
                                <path d="M0 6 L12 2 L24 6 M0 12 L12 8 L24 12" fill="none" stroke="#0b3d3a" strokeWidth="2.4" />
                            </svg>
                            <span className="text-[11px] text-swamp-800 dark:text-swamp-200">Exception</span>
                        </div>
                        <div className="flex items-center gap-1.5 col-span-2">
                            <span
                                className="w-5 h-3.5 rounded border border-swamp-900 shrink-0 flex items-center justify-center text-[9px] font-extrabold leading-none"
                                style={{ backgroundColor: "#2ec4b6", color: "#0b3d3a" }}
                            >
                                @
                            </span>
                            <span className="text-[11px] text-swamp-800 dark:text-swamp-200">Annotation</span>
                        </div>
                    </div>
                </div>
            </LegendSection>

            {/* Vibration */}
            <LegendSection title="Motion · Instability" defaultOpen={false}>
                <div className="grid grid-cols-3 gap-1 pt-1">
                    <div className="flex flex-col items-center">
                        <div className="w-3 h-3 bg-primary dark:bg-bright-turquoise-400 rounded-full mb-1" />
                        <span className="text-[11px] text-swamp-800 dark:text-swamp-200">Stable</span>
                        <span className="text-[10px] text-swamp-600 dark:text-swamp-400">I = 0</span>
                    </div>
                    <div className="flex flex-col items-center">
                        <div
                            className="w-3 h-3 bg-primary dark:bg-bright-turquoise-400 rounded-full mb-1 motion-reduce:!animate-none"
                            style={{ animation: "vibrate 0.6s infinite" }}
                        />
                        <span className="text-[11px] text-swamp-800 dark:text-swamp-200">Medium</span>
                        <span className="text-[10px] text-swamp-600 dark:text-swamp-400">0 &lt; I &lt; 1</span>
                    </div>
                    <div className="flex flex-col items-center">
                        <div
                            className="w-3 h-3 bg-primary dark:bg-bright-turquoise-400 rounded-full mb-1 motion-reduce:!animate-none"
                            style={{ animation: "vibrate 0.2s infinite" }}
                        />
                        <span className="text-[11px] text-swamp-800 dark:text-swamp-200">Unstable</span>
                        <span className="text-[10px] text-swamp-600 dark:text-swamp-400">I = 1</span>
                    </div>
                </div>
            </LegendSection>
        </div>
    </div>
    );
};

export default React.memo(DashboardLegend);
