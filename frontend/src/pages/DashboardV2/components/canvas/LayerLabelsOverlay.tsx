import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    FiAlertTriangle,
    FiArrowRight,
    FiCheck,
    FiChevronDown,
    FiCopy,
    FiDownload,
    FiLayers,
} from "react-icons/fi";
import {
    buildViolationExportFilename,
    formatViolationReportJson,
    formatViolationReportMarkdown,
} from "./layouts/index.ts";
import type { ViolationReport, ViolationSeverity } from "./layouts/index.ts";

const SEVERITY_CHIP_CLASSES: Record<ViolationSeverity, string> = {
    HIGH: "bg-red-100 dark:bg-rose-950/90 text-red-800 dark:text-rose-200 border-red-200 dark:border-rose-700/70",
    MEDIUM: "bg-orange-100 dark:bg-orange-950/90 text-orange-800 dark:text-orange-200 border-orange-200 dark:border-orange-700/70",
    LOW: "bg-yellow-100 dark:bg-amber-950/90 text-yellow-800 dark:text-amber-200 border-yellow-200 dark:border-amber-700/70",
};

export interface LayerLabelItem {
    key?: string;
    label: string;
    color?: string;
}

interface LayerLabelsOverlayProps {
    items: LayerLabelItem[];
    violationCount?: number | null;
    violationScopeLabel?: string | null;
    violationReport?: ViolationReport | null;
    selectedClassId?: string | null;
    onSelectViolationClass?: (classId: string) => void;
    hoveredItemKey?: string | null;
    onItemHover?: (key: string | null) => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Fall through to legacy textarea copy
        }
    }
    if (typeof document === "undefined") {
        return false;
    }
    try {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(textarea);
        return ok;
    } catch {
        return false;
    }
}

function downloadTextFile(content: string, filename: string, mimeType: string): void {
    if (typeof document === "undefined" || typeof URL === "undefined") {
        return;
    }
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);
}

const ReportNotices: React.FC<{ report: ViolationReport }> = ({ report }) => {
    const unclassified = report.coverage?.unclassified ?? 0;
    return (
        <>
            {unclassified > 0 && (
                <div className="text-[11px] text-swamp-600 dark:text-swamp-300 tabular-nums">
                    {`${unclassified} unclassified class${unclassified === 1 ? "" : "es"}`}
                </div>
            )}
            {report.legacyRoles && (
                <div className="text-[11px] text-orange-800 dark:text-amber-300">
                    Roles come from an older analysis. Re-run the analysis to apply the current rules.
                </div>
            )}
        </>
    );
};

const LayerLabelsOverlay: React.FC<LayerLabelsOverlayProps> = ({
    items,
    violationCount,
    violationScopeLabel,
    violationReport = null,
    selectedClassId = null,
    onSelectViolationClass,
    hoveredItemKey = null,
    onItemHover,
}) => {
    const [openPanel, setOpenPanel] = useState<"layers" | "violations" | null>(null);
    const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
    const copyResetTimerRef = useRef<number | null>(null);

    const hasInteractiveViolations =
        violationCount != null &&
        violationCount > 0 &&
        violationReport != null &&
        violationReport.groups.length > 0;

    useEffect(() => {
        if (openPanel === "violations" && !hasInteractiveViolations) {
            setOpenPanel(null);
        }
    }, [hasInteractiveViolations, openPanel]);

    useEffect(() => {
        setCopyState("idle");
        if (copyResetTimerRef.current !== null) {
            window.clearTimeout(copyResetTimerRef.current);
            copyResetTimerRef.current = null;
        }
    }, [violationReport]);

    useEffect(() => {
        if (openPanel === null) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.stopImmediatePropagation();
                setOpenPanel(null);
            }
        };
        window.addEventListener("keydown", handleKeyDown, true);
        return () => window.removeEventListener("keydown", handleKeyDown, true);
    }, [openPanel]);

    useEffect(() => {
        return () => {
            if (copyResetTimerRef.current !== null) {
                window.clearTimeout(copyResetTimerRef.current);
            }
        };
    }, []);

    const handleCopyMarkdown = useCallback(async () => {
        if (!violationReport) return;
        const md = formatViolationReportMarkdown(violationReport);
        const ok = await copyTextToClipboard(md);
        setCopyState(ok ? "copied" : "failed");
        if (copyResetTimerRef.current !== null) {
            window.clearTimeout(copyResetTimerRef.current);
        }
        copyResetTimerRef.current = window.setTimeout(() => {
            setCopyState("idle");
            copyResetTimerRef.current = null;
        }, 1800);
    }, [violationReport]);

    const handleDownloadMarkdown = useCallback(() => {
        if (!violationReport) return;
        const md = formatViolationReportMarkdown(violationReport);
        const filename = buildViolationExportFilename(violationReport, "md");
        downloadTextFile(md, filename, "text/markdown;charset=utf-8");
    }, [violationReport]);

    const handleDownloadJson = useCallback(() => {
        if (!violationReport) return;
        const json = formatViolationReportJson(violationReport);
        const filename = buildViolationExportFilename(violationReport, "json");
        downloadTextFile(json, filename, "application/json;charset=utf-8");
    }, [violationReport]);

    if (items.length === 0 && violationCount == null) {
        return null;
    }

    const scopeSuffix = violationScopeLabel ? ` (${violationScopeLabel})` : "";
    const layersExpanded = openPanel === "layers";
    const violationsExpanded = openPanel === "violations" && hasInteractiveViolations;
    // Without violations there is no panel to open, but the count may still be unreliable.
    const showStandaloneNotices =
        !hasInteractiveViolations &&
        violationReport != null &&
        (violationReport.legacyRoles || (violationReport.coverage?.unclassified ?? 0) > 0);

    return (
        <div className="pointer-events-auto flex flex-col items-start gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
                {items.length > 0 && (
                    <button
                        type="button"
                        aria-expanded={layersExpanded}
                        onClick={() =>
                            setOpenPanel((prev) => (prev === "layers" ? null : "layers"))
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/85 dark:bg-swamp-950/88 backdrop-blur-md px-2.5 py-1 text-xs font-medium text-swamp-900 dark:text-swamp-100 shadow-sm border border-bright-turquoise-200/80 dark:border-swamp-700/90 hover:border-bright-turquoise-400 hover:bg-white/95 dark:hover:bg-swamp-900 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                    >
                        <FiLayers className="w-3.5 h-3.5 text-primary-dark dark:text-bright-turquoise-400" aria-hidden={true} />
                        <span>Layers</span>
                        <span className="text-[11px] font-semibold text-bright-turquoise-800 dark:text-bright-turquoise-300 bg-bright-turquoise-100/80 dark:bg-bright-turquoise-950 px-1.5 rounded-full tabular-nums">
                            {items.length}
                        </span>
                        <FiChevronDown
                            className={`w-3 h-3 text-swamp-600 dark:text-swamp-300 transition-transform duration-150 ${
                                layersExpanded ? "rotate-180" : ""
                            }`}
                            aria-hidden={true}
                        />
                    </button>
                )}

                {violationCount != null &&
                    (hasInteractiveViolations ? (
                        <button
                            type="button"
                            aria-expanded={violationsExpanded}
                            aria-label={`${violationCount} architectural violation${violationCount === 1 ? "" : "s"}${scopeSuffix}`}
                            title="Inspect and export architectural violations"
                            onClick={() =>
                                setOpenPanel((prev) =>
                                    prev === "violations" ? null : "violations",
                                )
                            }
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-sm border backdrop-blur-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${
                                violationsExpanded
                                    ? "bg-red-600 text-white border-red-600"
                                    : "bg-red-50/95 dark:bg-rose-950/90 text-red-700 dark:text-rose-200 border-red-200 dark:border-rose-700/80 hover:border-red-400 hover:bg-red-100/90 dark:hover:bg-rose-900/90"
                            }`}
                        >
                            <FiAlertTriangle
                                className={`w-3.5 h-3.5 shrink-0 ${
                                    violationsExpanded ? "text-amber-200" : "text-red-600 dark:text-rose-400"
                                }`}
                                aria-hidden={true}
                            />
                            <span className="tabular-nums">
                                {`${violationCount} violation${violationCount === 1 ? "" : "s"}${scopeSuffix}`}
                            </span>
                            <FiChevronDown
                                className={`w-3 h-3 transition-transform duration-150 ${
                                    violationsExpanded ? "rotate-180 text-white" : "text-red-500 dark:text-rose-400"
                                }`}
                                aria-hidden={true}
                            />
                        </button>
                    ) : (
                        <span
                            aria-live="polite"
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-sm border backdrop-blur-md ${
                                violationCount > 0
                                    ? "bg-red-50/95 dark:bg-rose-950/90 text-red-700 dark:text-rose-200 border-red-200 dark:border-rose-700/80"
                                    : "bg-emerald-50/95 dark:bg-emerald-950/90 text-emerald-700 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700/80"
                            }`}
                        >
                            {violationCount > 0 && (
                                <FiAlertTriangle
                                    className="w-3.5 h-3.5 text-red-600 dark:text-rose-400 shrink-0"
                                    aria-hidden={true}
                                />
                            )}
                            {violationCount === 0
                                ? `0 violations${scopeSuffix}`
                                : `${violationCount} violation${violationCount === 1 ? "" : "s"}${scopeSuffix}`}
                        </span>
                    ))}
            </div>

            {showStandaloneNotices && violationReport && (
                <div className="max-w-[260px] rounded-lg bg-white/90 dark:bg-swamp-950/90 backdrop-blur-md px-2.5 py-1.5 shadow-sm border border-swamp-200/80 dark:border-swamp-700 space-y-0.5">
                    <ReportNotices report={violationReport} />
                </div>
            )}

            {layersExpanded && items.length > 0 && (
                <ul
                    aria-label="Scene layers"
                    className="w-[260px] max-h-[min(16rem,calc(100vh-12rem))] overflow-y-auto rounded-2xl bg-white/90 dark:bg-swamp-950/95 backdrop-blur-lg p-2 shadow-lg border border-bright-turquoise-200/90 dark:border-swamp-700 space-y-1"
                >
                    {items.map((item) => {
                        const isItemHovered = Boolean(item.key && hoveredItemKey === item.key);
                        return (
                            <li
                                key={item.key ?? item.label}
                                title={item.label}
                                onMouseEnter={() => item.key && onItemHover?.(item.key)}
                                onMouseLeave={() => item.key && onItemHover?.(null)}
                                className={`flex items-center gap-2 text-swamp-900 dark:text-swamp-100 text-xs px-2 py-1 rounded-lg transition-colors ${
                                    isItemHovered
                                        ? "bg-bright-turquoise-100/90 dark:bg-bright-turquoise-950/80 font-semibold"
                                        : "bg-swamp-50/60 dark:bg-swamp-900/70"
                                } ${item.key ? "cursor-pointer" : ""}`}
                            >
                                {item.color && (
                                    <span
                                        aria-hidden="true"
                                        className="inline-block w-2.5 h-2.5 rounded-full shrink-0 border border-black/15 dark:border-white/20"
                                        style={{ backgroundColor: item.color }}
                                    />
                                )}
                                <span className="truncate">{item.label}</span>
                            </li>
                        );
                    })}
                </ul>
            )}

            {violationsExpanded && violationReport && (
                <div
                    role="region"
                    aria-label="Architectural violations"
                    className="w-[340px] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white/95 dark:bg-swamp-950/95 backdrop-blur-lg shadow-xl border border-red-200/90 dark:border-rose-800/80 overflow-hidden"
                >
                    <div className="px-3 py-2.5 border-b border-red-100 dark:border-rose-900/80 bg-red-50/50 dark:bg-rose-950/40 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-red-900 dark:text-rose-200">
                                    <FiAlertTriangle
                                        className="w-3.5 h-3.5 text-red-600 dark:text-rose-400 shrink-0"
                                        aria-hidden={true}
                                    />
                                    <span className="truncate">
                                        {violationReport.architecture === "hexagonal"
                                            ? "Hexagonal violations"
                                            : "Layer violations"}
                                    </span>
                                </div>
                                <div className="text-[11px] text-swamp-600 dark:text-swamp-300 mt-0.5 tabular-nums">
                                    {violationReport.totalViolations} violation
                                    {violationReport.totalViolations === 1 ? "" : "s"} across{" "}
                                    {violationReport.offenderCount} class
                                    {violationReport.offenderCount === 1 ? "" : "es"}
                                </div>
                                {violationReport.architecture === "hexagonal" && (
                                    <div className="text-[11px] text-swamp-600 dark:text-swamp-300 tabular-nums">
                                        {`${violationReport.edgeViolationCount} between classes, ${violationReport.externalViolationCount} external`}
                                    </div>
                                )}
                                <ReportNotices report={violationReport} />
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => void handleCopyMarkdown()}
                                title="Copy concise Markdown report for AI agents or PRs"
                                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${
                                    copyState === "copied"
                                        ? "bg-emerald-600 text-white"
                                        : copyState === "failed"
                                          ? "bg-red-600 text-white"
                                          : "bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 hover:bg-swamp-800 dark:hover:bg-bright-turquoise-300"
                                }`}
                            >
                                {copyState === "copied" ? (
                                    <FiCheck className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                                ) : copyState === "failed" ? (
                                    <FiAlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                                ) : (
                                    <FiCopy className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                                )}
                                <span>
                                    {copyState === "copied"
                                        ? "Copied!"
                                        : copyState === "failed"
                                          ? "Copy failed"
                                          : "Copy Markdown"}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={handleDownloadMarkdown}
                                title="Download Markdown report (.md)"
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-swamp-900 text-swamp-800 dark:text-swamp-100 border border-swamp-200 dark:border-swamp-700 hover:border-swamp-400 hover:bg-swamp-50 dark:hover:bg-swamp-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                            >
                                <FiDownload className="w-3 h-3 shrink-0" aria-hidden={true} />
                                <span>.md</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleDownloadJson}
                                title="Download structured JSON report (.json)"
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-swamp-900 text-swamp-800 dark:text-swamp-100 border border-swamp-200 dark:border-swamp-700 hover:border-swamp-400 hover:bg-swamp-50 dark:hover:bg-swamp-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                            >
                                <FiDownload className="w-3 h-3 shrink-0" aria-hidden={true} />
                                <span>.json</span>
                            </button>
                        </div>
                    </div>

                    <ul
                        aria-label="Offending classes"
                        className="max-h-[min(18rem,calc(100vh-17rem))] overflow-y-auto p-2 space-y-1.5"
                    >
                        {violationReport.groups.map((group) => {
                            const isSelected = selectedClassId === group.offender.id;
                            return (
                                <li key={group.offender.id}>
                                    <button
                                        type="button"
                                        title={`Select ${group.offender.qualifiedName}`}
                                        onClick={() => onSelectViolationClass?.(group.offender.id)}
                                        className={`w-full text-left rounded-xl p-2 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${
                                            isSelected
                                                ? "bg-red-50/90 dark:bg-rose-950/70 border-red-300 dark:border-rose-600 shadow-xs"
                                                : "bg-swamp-50/50 dark:bg-swamp-900/70 border-swamp-100 dark:border-swamp-800 hover:bg-red-50/50 dark:hover:bg-rose-950/40 hover:border-red-200 dark:hover:border-rose-800"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="min-w-0 flex items-center gap-1.5">
                                                <span className="text-xs font-semibold text-swamp-950 dark:text-swamp-50 truncate">
                                                    {group.offender.name}
                                                </span>
                                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-white/90 dark:bg-swamp-950 text-swamp-700 dark:text-swamp-200 border border-swamp-200/80 dark:border-swamp-700 shrink-0">
                                                    {group.offender.zone}
                                                </span>
                                            </div>
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-100 dark:bg-rose-950 text-red-700 dark:text-rose-300 tabular-nums shrink-0">
                                                {group.violations.length}
                                            </span>
                                        </div>

                                        <div className="mt-1.5 space-y-1">
                                            {group.violations.map((v) => (
                                                <div
                                                    key={v.edgeKey}
                                                    title={`${v.ruleTitle} — ${v.dependsOn.qualifiedName}`}
                                                    className="flex items-center gap-1 text-[11px] text-swamp-700 dark:text-swamp-300 min-w-0"
                                                >
                                                    <FiArrowRight
                                                        className="w-3 h-3 text-red-500 dark:text-rose-400 shrink-0"
                                                        aria-hidden={true}
                                                    />
                                                    <span
                                                        className={`font-mono text-[9px] font-semibold px-1 rounded border shrink-0 ${SEVERITY_CHIP_CLASSES[v.severity]}`}
                                                    >
                                                        {v.severity}
                                                    </span>
                                                    <span className="truncate font-medium text-swamp-800 dark:text-swamp-100">
                                                        {v.dependsOn.name}
                                                    </span>
                                                    <span className="text-[10px] text-red-700/90 dark:text-rose-300 shrink-0">
                                                        ({v.dependsOn.zone})
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
        </div>
    );
};

export default React.memo(LayerLabelsOverlay);
