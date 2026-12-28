import React, { useCallback, useEffect, useState } from "react";
import { FiHelpCircle, FiMap } from "react-icons/fi";
import { useProjectContext } from "../../context/ProjectContext";
import { useNavigation } from "../../context/NavigationContext";
import { countProjectClasses } from "../../services/projectStorage.ts";
import CompUnitsScene from "./components/canvas/CompUnitsScene.tsx";
import type { SceneMetadata, SearchableClassItem } from "./components/canvas/CompUnitsScene.tsx";
import LayerLabelsOverlay from "./components/canvas/LayerLabelsOverlay.tsx";
import LayoutModeSwitcher from "./components/canvas/LayoutModeSwitcher.tsx";
import type { LineVisibilityMode } from "./components/canvas/agrupators/DependencyLinesLayer.tsx";
import { suggestDefaultLayout } from "./components/canvas/layouts/sceneLayouts.ts";
import type { SceneLayoutMode } from "./components/canvas/layouts/sceneLayouts.ts";
import ProcessedClassInfoCard from "./components/info/ProcessedClassInfoCard.tsx";
import DashboardLegend from "./components/legend/DashboardLegend.tsx";
import CanvasNavigationTips from "./components/navigation/CanvasNavigationTips.tsx";
import ProjectSwitcherPill from "./components/hud/ProjectSwitcherPill.tsx";
import ClassSearchModal from "./components/hud/ClassSearchModal.tsx";
import type { ProcessedClassInstance } from "../../types/ProcessedClassInstance.ts";

const EMPTY_SCENE_META: SceneMetadata = {
    availableModules: [],
    layerLabelItems: [],
    outwardViolationCount: null,
    violationReport: null,
    searchableClasses: [],
    unitById: new Map(),
};

const DashboardV2: React.FC = () => {
    const {
        projectData,
        rootProjectData,
        subProjects,
        selectedSubProjectIndex,
        activeProjectId,
        savedProjects,
        selectSavedProject,
        removeSavedProject,
        isLoadingInitialData,
        initialDataError,
        retryLoadInitialData,
    } = useProjectContext();
    const { setCurrentPage, focusedClassId, clearFocusedClassId } = useNavigation();

    const [selectedCube, setSelectedCube] = useState<string | null>(null);
    const [selectedUnit, setSelectedUnit] = useState<ProcessedClassInstance | null>(null);
    const [vibrationEnabled, setVibrationEnabled] = useState(true);
    const [layoutMode, setLayoutMode] = useState<SceneLayoutMode>(() =>
        projectData ? suggestDefaultLayout(projectData) : "layers",
    );
    const [lineVisibility, setLineVisibility] = useState<LineVisibilityMode>("auto");
    const [selectedModule, setSelectedModule] = useState<string | null>(null);
    const [hoveredHudLayerKey, setHoveredHudLayerKey] = useState<string | null>(null);
    const [cameraResetNonce, setCameraResetNonce] = useState(0);
    const [sceneMeta, setSceneMeta] = useState<SceneMetadata>(EMPTY_SCENE_META);

    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [activeBottomPanel, setActiveBottomPanel] = useState<"legend" | "tips" | null>(null);

    useEffect(() => {
        setSelectedCube(null);
        setSelectedUnit(null);
        setSelectedModule(null);
        if (projectData) {
            setLayoutMode(suggestDefaultLayout(projectData));
            const totalClasses = countProjectClasses(projectData);
            setVibrationEnabled(totalClasses <= 250);
        }
    }, [projectData]);

    useEffect(() => {
        if (!focusedClassId || sceneMeta.unitById.size === 0) {
            return;
        }
        const direct = sceneMeta.unitById.get(focusedClassId);
        if (direct) {
            setSelectedCube(focusedClassId);
            setSelectedUnit(direct);
            clearFocusedClassId();
            return;
        }
        const fallback = sceneMeta.searchableClasses.find(
            (item) => item.id === focusedClassId || item.name === focusedClassId,
        );
        if (fallback) {
            setSelectedCube(fallback.id);
            setSelectedUnit(fallback.unit);
            clearFocusedClassId();
        }
    }, [clearFocusedClassId, focusedClassId, sceneMeta.searchableClasses, sceneMeta.unitById]);

    // Global keyboard shortcuts: Ctrl+K / Cmd+K for search, Esc to close/deselect
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                setIsSearchOpen((prev) => !prev);
                return;
            }
            if (event.key === "Escape") {
                if (isSearchOpen) {
                    setIsSearchOpen(false);
                } else if (activeBottomPanel) {
                    setActiveBottomPanel(null);
                } else if (selectedCube) {
                    setSelectedCube(null);
                    setSelectedUnit(null);
                }
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [activeBottomPanel, isSearchOpen, selectedCube]);

    const handleLayoutModeChange = useCallback((mode: SceneLayoutMode) => {
        setLayoutMode(mode);
        setSelectedCube(null);
        setSelectedUnit(null);
        setHoveredHudLayerKey(null);
        if (mode === "codeCity") {
            setLineVisibility((prev) => (prev === "violations" ? "auto" : prev));
        }
    }, []);

    const handleSelectedModuleChange = useCallback((moduleKey: string | null) => {
        setSelectedModule(moduleKey);
        setSelectedCube(null);
        setSelectedUnit(null);
    }, []);

    const handleSelectCube = useCallback(
        (name: string | null, unit: ProcessedClassInstance | null) => {
            setSelectedCube(name);
            setSelectedUnit(unit);
        },
        [],
    );

    const handleSelectFromSearch = useCallback((item: SearchableClassItem) => {
        setSelectedCube(item.id);
        setSelectedUnit(item.unit);
    }, []);

    const handleSelectDependency = useCallback(
        (depId: string) => {
            const targetUnit = sceneMeta.unitById.get(depId);
            if (targetUnit) {
                setSelectedCube(depId);
                setSelectedUnit(targetUnit);
            }
        },
        [sceneMeta.unitById],
    );

    const canSelectDependency = useCallback(
        (depId: string) => sceneMeta.unitById.has(depId),
        [sceneMeta.unitById],
    );

    const handleResetCamera = useCallback(() => {
        setCameraResetNonce((n) => n + 1);
    }, []);

    if (!projectData) {
        if (isLoadingInitialData) {
            return (
                <div className="flex flex-1 items-center justify-center min-h-[60vh] px-4">
                    <div className="bg-white/85 dark:bg-swamp-900/80 backdrop-blur-md border border-swamp-200 dark:border-swamp-800 rounded-2xl shadow-sm px-8 py-6 text-center space-y-2">
                        <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary-dark dark:text-bright-turquoise-400">
                            ArchEv // 3D Viewport
                        </div>
                        <p className="text-swamp-950 dark:text-swamp-50 font-semibold text-sm">Loading project…</p>
                    </div>
                </div>
            );
        }

        if (initialDataError) {
            return (
                <div className="flex flex-1 items-center justify-center min-h-[60vh] px-4">
                    <div className="bg-white/85 dark:bg-swamp-900/80 backdrop-blur-md border border-swamp-200 dark:border-swamp-800 rounded-2xl shadow-sm p-8 max-w-md w-full flex flex-col items-center gap-4 text-center">
                        <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary-dark dark:text-bright-turquoise-400">
                            ArchEv // 3D Viewport
                        </div>
                        <p className="text-swamp-900 dark:text-swamp-200 text-sm leading-relaxed">{initialDataError}</p>
                        <button
                            type="button"
                            onClick={retryLoadInitialData}
                            className="px-5 py-2.5 rounded-xl bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 font-semibold text-sm shadow-xs cursor-pointer transition-colors hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-swamp-950"
                        >
                            Retry
                        </button>
                    </div>
                </div>
            );
        }

        return (
            <div className="flex flex-1 items-center justify-center min-h-[60vh] px-4">
                <div className="bg-white/85 dark:bg-swamp-900/80 backdrop-blur-md border border-swamp-200 dark:border-swamp-800 rounded-2xl shadow-sm p-8 max-w-md w-full flex flex-col items-center gap-4 text-center">
                    <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary-dark dark:text-bright-turquoise-400">
                        ArchEv // 3D Viewport
                    </div>
                    <p className="text-swamp-950 dark:text-swamp-50 font-bold text-base">No project loaded yet.</p>
                    <p className="text-swamp-700 dark:text-swamp-200 text-sm">
                        Upload a Spring Boot archive or enter a GitHub repository URL to inspect its 3D architecture.
                    </p>
                    <button
                        type="button"
                        onClick={() => setCurrentPage("load")}
                        className="px-5 py-2.5 rounded-xl bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 font-semibold text-sm shadow-xs cursor-pointer transition-colors hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-swamp-950"
                    >
                        Analyze a Project
                    </button>
                </div>
            </div>
        );
    }

    const totalClasses = countProjectClasses(projectData);
    const effectiveModule = selectedModule;
    const effectiveProjectName =
        (subProjects?.length ?? 0) > 1 && rootProjectData
            ? `${rootProjectData.projectName} / ${
                  projectData.rootPath && projectData.rootPath !== "."
                      ? projectData.rootPath
                      : projectData.projectName
              }`
            : projectData.projectName || "Untitled Project";
    const effectiveGitMetadata = projectData.gitMetadata ?? rootProjectData?.gitMetadata;

    return (
        <div className="relative flex-1 w-full h-full min-h-0 overflow-hidden">
            {/* Full-bleed 3D Canvas */}
            <CompUnitsScene
                projectData={projectData}
                projectDisplayName={effectiveProjectName}
                fallbackGitMetadata={effectiveGitMetadata}
                selectedCube={selectedCube}
                setSelectedCube={handleSelectCube}
                vibrationEnabled={vibrationEnabled}
                layoutMode={layoutMode}
                lineVisibility={lineVisibility}
                selectedModule={effectiveModule}
                hoveredHudLayerKey={hoveredHudLayerKey}
                cameraResetNonce={cameraResetNonce}
                onSceneMetaChange={setSceneMeta}
            />

            {/* Floating HUD Layer */}
            <div className="pointer-events-none absolute inset-0 z-10">
                {/* Top-Left: Project Switcher + Collapsible Layers */}
                <div className="absolute top-3 left-3 flex flex-col items-start gap-2 z-20">
                    <ProjectSwitcherPill
                        projectName={effectiveProjectName}
                        classCount={totalClasses}
                        language={projectData.language}
                        gitMetadata={effectiveGitMetadata}
                        activeProjectId={activeProjectId}
                        selectedSubProjectIndex={selectedSubProjectIndex}
                        savedProjects={savedProjects}
                        onSelectProject={(id, subIdx) => void selectSavedProject(id, subIdx)}
                        onRemoveProject={(id) => void removeSavedProject(id)}
                        onAnalyzeNew={() => setCurrentPage("load")}
                        onOpenInstructions={() => setCurrentPage("instructions")}
                    />
                    <LayerLabelsOverlay
                        items={sceneMeta.layerLabelItems}
                        violationCount={sceneMeta.outwardViolationCount}
                        violationScopeLabel={effectiveModule ? `${effectiveModule} only` : null}
                        violationReport={sceneMeta.violationReport}
                        selectedClassId={selectedCube}
                        onSelectViolationClass={handleSelectDependency}
                        hoveredItemKey={hoveredHudLayerKey}
                        onItemHover={setHoveredHudLayerKey}
                    />
                </div>

                {/* Top-Center: Unified Control Dock */}
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-1.5rem)]">
                    <LayoutModeSwitcher
                        mode={layoutMode}
                        onChange={handleLayoutModeChange}
                        lineVisibility={lineVisibility}
                        onLineVisibilityChange={setLineVisibility}
                        vibrationEnabled={vibrationEnabled}
                        onVibrationChange={setVibrationEnabled}
                        availableModules={sceneMeta.availableModules}
                        selectedModule={effectiveModule}
                        onSelectedModuleChange={handleSelectedModuleChange}
                        onOpenSearch={() => setIsSearchOpen(true)}
                        onResetCamera={handleResetCamera}
                    />
                </div>

                {/* Bottom-Left: Legend & Controls Popovers */}
                <div className="absolute bottom-3 left-3 flex flex-col items-start gap-2 z-20">
                    {activeBottomPanel === "legend" && (
                        <div className="pointer-events-auto animate-fadeIn">
                            <DashboardLegend onClose={() => setActiveBottomPanel(null)} />
                        </div>
                    )}
                    {activeBottomPanel === "tips" && (
                        <div className="pointer-events-auto animate-fadeIn">
                            <CanvasNavigationTips onClose={() => setActiveBottomPanel(null)} />
                        </div>
                    )}

                    <div className="pointer-events-auto flex items-center gap-1.5">
                        <button
                            type="button"
                            aria-expanded={activeBottomPanel === "legend"}
                            onClick={() =>
                                setActiveBottomPanel((prev) => (prev === "legend" ? null : "legend"))
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-md border backdrop-blur-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 ${
                                activeBottomPanel === "legend"
                                    ? "bg-swamp-950 text-white border-swamp-950 dark:bg-bright-turquoise-400 dark:text-swamp-950 dark:border-bright-turquoise-400"
                                    : "bg-white/85 dark:bg-swamp-950/88 text-swamp-900 dark:text-swamp-100 border-bright-turquoise-200/90 dark:border-swamp-700/90 hover:border-bright-turquoise-400 hover:bg-white/95 dark:hover:bg-swamp-900"
                            }`}
                        >
                            <FiMap className={`w-3.5 h-3.5 ${activeBottomPanel === "legend" ? "text-bright-turquoise-300 dark:text-swamp-950" : "dark:text-bright-turquoise-400"}`} aria-hidden={true} />
                            Legend
                        </button>

                        <button
                            type="button"
                            aria-label="Controls and keyboard shortcuts"
                            title="Controls & shortcuts"
                            aria-expanded={activeBottomPanel === "tips"}
                            onClick={() =>
                                setActiveBottomPanel((prev) => (prev === "tips" ? null : "tips"))
                            }
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-full shadow-md border backdrop-blur-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 ${
                                activeBottomPanel === "tips"
                                    ? "bg-swamp-950 text-bright-turquoise-300 border-swamp-950 dark:bg-bright-turquoise-400 dark:text-swamp-950 dark:border-bright-turquoise-400"
                                    : "bg-white/85 dark:bg-swamp-950/88 text-swamp-800 dark:text-swamp-100 border-bright-turquoise-200/90 dark:border-swamp-700/90 hover:border-bright-turquoise-400 hover:bg-white/95 dark:hover:bg-swamp-900"
                            }`}
                        >
                            <FiHelpCircle className="w-4 h-4" aria-hidden={true} />
                        </button>
                    </div>
                </div>

                {/* Right: Auto-opening Floating Class Inspector Drawer */}
                {selectedUnit && (
                    <div className="absolute top-16 bottom-3 right-3 z-20 flex items-start animate-fadeIn">
                        <ProcessedClassInfoCard
                            unit={selectedUnit}
                            onClose={() => handleSelectCube(null, null)}
                            onSelectDependency={handleSelectDependency}
                            canSelectDependency={canSelectDependency}
                        />
                    </div>
                )}
            </div>

            {/* Quick Class Search Modal (Ctrl+K) */}
            <ClassSearchModal
                open={isSearchOpen}
                items={sceneMeta.searchableClasses}
                selectedId={selectedCube}
                onSelect={handleSelectFromSearch}
                onClose={() => setIsSearchOpen(false)}
            />
        </div>
    );
};

export default DashboardV2;
