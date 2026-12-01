import React, { useState } from "react";
import { FiBox } from "react-icons/fi";
import { useNavigation } from "../../context/NavigationContext";
import { IS_DEMO_MODE } from "../../config/demo";

type GuideTab = "views" | "architecture" | "metrics" | "legend";

const TABS: { id: GuideTab; index: string; label: string }[] = [
    { id: "views", index: "01", label: "3D Views" },
    { id: "architecture", index: "02", label: "Architecture" },
    { id: "metrics", index: "03", label: "Metrics" },
    { id: "legend", index: "04", label: "Visual Legend" },
];

const Instructions: React.FC = () => {
    const { setCurrentPage } = useNavigation();
    const [activeTab, setActiveTab] = useState<GuideTab>("views");

    return (
        <div className="w-full max-w-5xl mx-auto py-8 sm:py-12 px-5 sm:px-8 space-y-8">
            {/* Open Blueprint Header */}
            <header className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-swamp-200/90">
                <div className="space-y-1.5">
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-dark">
                        ArchEv // Reference Manual
                    </div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-swamp-950">
                        Guide
                    </h1>
                    <p className="text-sm text-swamp-700">
                        3D layouts, architectural classifications, maintainability metrics, and visual encodings.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => setCurrentPage(IS_DEMO_MODE ? "dashboard" : "load")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-swamp-950 text-white font-semibold text-sm shadow-xs hover:bg-primary-dark transition-colors cursor-pointer"
                >
                    <FiBox className="w-4 h-4 text-bright-turquoise-300" aria-hidden={true} />
                    {IS_DEMO_MODE ? "Open Sample 3D" : "Open Projects"}
                </button>
            </header>

            {/* Hairline Indexed Tab Bar */}
            <div
                role="tablist"
                aria-label="Guide sections"
                className="flex flex-wrap items-center gap-1 border-b border-swamp-200/90"
            >
                {TABS.map(({ id, index, label }) => {
                    const isActive = activeTab === id;
                    return (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setActiveTab(id)}
                            className={`relative inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 ${
                                isActive
                                    ? "text-swamp-950"
                                    : "text-swamp-600 hover:text-swamp-950"
                            }`}
                        >
                            <span className={`font-mono text-[11px] ${isActive ? "text-primary-dark" : "text-swamp-400"}`}>
                                {index}
                            </span>
                            {label}
                            {isActive && (
                                <span
                                    aria-hidden="true"
                                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-bright-turquoise-500"
                                />
                            )}
                        </button>
                    );
                })}
            </div>

            {/* Technical Reference Surface */}
            <div className="rounded-xl bg-white/85 backdrop-blur-md border border-swamp-200/80 shadow-xs p-6 sm:p-8 animate-fadeIn">
                {activeTab === "views" && (
                    <div className="divide-y divide-swamp-100">
                        <div className="pb-5">
                            <h2 className="text-lg font-bold text-swamp-950">4 Interactive 3D Views</h2>
                            <p className="text-sm text-swamp-700 mt-1">
                                Switch layouts from the top-center dock in the 3D Dashboard. Press{" "}
                                <kbd className="font-mono px-1.5 py-0.5 rounded bg-swamp-100 text-swamp-900 text-xs font-semibold">
                                    Ctrl+K
                                </kbd>{" "}
                                to search and jump directly to any class.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-swamp-100">
                            <div className="py-5 md:pr-6 space-y-1.5">
                                <div className="font-mono text-[11px] font-semibold text-primary-dark">01 / LAYERS</div>
                                <h3 className="text-sm font-bold text-swamp-950">Vertical Spring Boot Tiers</h3>
                                <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                    Stacks Controllers, Services, Repositories, Entities, Other, and Tests vertically to expose cross-layer shortcuts.
                                </p>
                            </div>
                            <div className="py-5 md:pl-6 space-y-1.5">
                                <div className="font-mono text-[11px] font-semibold text-primary-dark">02 / FLOW</div>
                                <h3 className="text-sm font-bold text-swamp-950">Left-to-Right Request Pipeline</h3>
                                <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                    Arranges tiers horizontally from entry points to persistence so dependency direction reads naturally left-to-right.
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-swamp-100">
                            <div className="py-5 md:pr-6 space-y-1.5">
                                <div className="font-mono text-[11px] font-semibold text-primary-dark">03 / CODE CITY</div>
                                <h3 className="text-sm font-bold text-swamp-950">Package Districts &amp; Size Skyscrapers</h3>
                                <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                    Maps Java packages as nested platforms and classes as buildings scaled by LOC, highlighting oversized modules.
                                </p>
                            </div>
                            <div className="py-5 md:pl-6 space-y-1.5">
                                <div className="font-mono text-[11px] font-semibold text-primary-dark">04 / HEXAGONAL</div>
                                <h3 className="text-sm font-bold text-swamp-950">Concentric Rings &amp; Violations</h3>
                                <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                    Places Domain at the center surrounded by Application, Ports, and Adapters. Flags outward dependency violations in red and supports per-module filtering.
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === "architecture" && (
                    <div className="divide-y divide-swamp-100">
                        <div className="pb-5">
                            <h2 className="text-lg font-bold text-swamp-950">Architectural Classification</h2>
                            <p className="text-sm text-swamp-700 mt-1">
                                Every Java type is classified from Spring annotations, package conventions, and import graph analysis.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 pt-5">
                            <div className="space-y-1">
                                <div className="font-mono text-[11px] font-semibold text-primary-dark">TIER 01</div>
                                <h3 className="text-sm font-bold text-swamp-950">Controllers</h3>
                                <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                    HTTP/API entry points receiving external requests and delegating to application services.
                                </p>
                            </div>
                            <div className="space-y-1">
                                <div className="font-mono text-[11px] font-semibold text-primary-dark">TIER 02</div>
                                <h3 className="text-sm font-bold text-swamp-950">Services</h3>
                                <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                    Orchestrate business rules, domain workflows, and transactional boundaries.
                                </p>
                            </div>
                            <div className="space-y-1">
                                <div className="font-mono text-[11px] font-semibold text-primary-dark">TIER 03</div>
                                <h3 className="text-sm font-bold text-swamp-950">Repositories</h3>
                                <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                    Persistence adapters handling database queries, files, or external storage.
                                </p>
                            </div>
                            <div className="space-y-1">
                                <div className="font-mono text-[11px] font-semibold text-primary-dark">TIER 04</div>
                                <h3 className="text-sm font-bold text-swamp-950">Entities &amp; Pure Domain</h3>
                                <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                    Core data models. Types with zero framework imports are tagged as <strong className="text-emerald-700">Pure Domain</strong>.
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === "metrics" && (
                    <div className="divide-y divide-swamp-100">
                        <div className="pb-5">
                            <h2 className="text-lg font-bold text-swamp-950">AST Maintainability Metrics</h2>
                            <p className="text-sm text-swamp-700 mt-1">
                                Computed directly from the Java 21 AST for every class in the project.
                            </p>
                        </div>

                        <div className="py-5 grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 md:gap-6">
                            <div className="font-mono text-xs font-bold text-primary-dark">
                                Cyclomatic Complexity
                            </div>
                            <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                Counts independent logical execution paths. High values indicate dense branching that is harder to reason about and test.
                            </p>
                        </div>

                        <div className="py-5 grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 md:gap-6">
                            <div className="font-mono text-xs font-bold text-primary-dark">
                                Cohesion (LCOM5)
                            </div>
                            <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                Measures how closely methods collaborate on shared fields. Values near 0 indicate high cohesion; values near 1 indicate fragmented responsibilities. Shown as N/A for interfaces, enums, annotations, exceptions, and records.
                            </p>
                        </div>

                        <div className="pt-5 grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 md:gap-6">
                            <div className="font-mono text-xs font-bold text-primary-dark">
                                Coupling &amp; Instability
                            </div>
                            <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                                <strong>Ca</strong> counts incoming dependents; <strong>Ce</strong> counts outgoing dependencies. Instability{" "}
                                <code className="font-mono px-1.5 py-0.5 rounded bg-swamp-50 border border-swamp-200 text-xs text-swamp-900">
                                    I = Ce / (Ca + Ce)
                                </code>{" "}
                                spans from 0 (maximally stable) to 1 (maximally unstable).
                            </p>
                        </div>
                    </div>
                )}

                {activeTab === "legend" && (
                    <div className="divide-y divide-swamp-100">
                        <div className="pb-5">
                            <h2 className="text-lg font-bold text-swamp-950">3D Visual Encoding</h2>
                            <p className="text-sm text-swamp-700 mt-1">
                                Every block in the 3D scene encodes four dimensions simultaneously.
                            </p>
                        </div>

                        <div className="py-5 grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-3">
                                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary-dark">
                                    01 / Color · Cyclomatic Complexity
                                </div>
                                <div className="grid grid-cols-2 gap-2.5 text-xs">
                                    <div className="flex items-center gap-2.5 py-1.5 px-2.5 rounded-lg bg-swamp-50/70 border border-swamp-100">
                                        <span className="w-3 h-3 rounded-full bg-green-400 border border-green-600 shrink-0" />
                                        <span className="font-mono text-swamp-900">0–10 · Low</span>
                                    </div>
                                    <div className="flex items-center gap-2.5 py-1.5 px-2.5 rounded-lg bg-swamp-50/70 border border-swamp-100">
                                        <span className="w-3 h-3 rounded-full bg-yellow-400 border border-yellow-600 shrink-0" />
                                        <span className="font-mono text-swamp-900">11–20 · Med</span>
                                    </div>
                                    <div className="flex items-center gap-2.5 py-1.5 px-2.5 rounded-lg bg-swamp-50/70 border border-swamp-100">
                                        <span className="w-3 h-3 rounded-full bg-orange-400 border border-orange-600 shrink-0" />
                                        <span className="font-mono text-swamp-900">21–40 · High</span>
                                    </div>
                                    <div className="flex items-center gap-2.5 py-1.5 px-2.5 rounded-lg bg-swamp-50/70 border border-swamp-100">
                                        <span className="w-3 h-3 rounded-full bg-red-500 border border-red-700 shrink-0" />
                                        <span className="font-mono text-swamp-900">41+ · Very High</span>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-3">
                                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary-dark">
                                    02 / Shape &amp; Motion
                                </div>
                                <div className="space-y-2.5 text-xs text-swamp-800">
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-4 shrink-0 bg-swamp-900 rounded-xs" />
                                        <span><strong>Regular box:</strong> High cohesion (LCOM5 ≈ 0) or N/A</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-4 shrink-0 bg-swamp-900 rounded-xs transform skew-x-12 skew-y-3" />
                                        <span><strong>Skewed box:</strong> Low cohesion (LCOM5 ≈ 1)</span>
                                    </div>
                                    <div className="flex items-center gap-3 pt-1">
                                        <div
                                            className="w-3.5 h-3.5 bg-bright-turquoise-500 rounded-full shrink-0 motion-reduce:!animate-none"
                                            style={{ animation: "vibrate 0.25s infinite" }}
                                        />
                                        <span><strong>Vibration:</strong> Scales with Instability (I → 1)</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Instructions;
