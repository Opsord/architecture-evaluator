import React, { useCallback, useEffect, useState } from "react";
import { useProjectContext } from "../../context/ProjectContext";
import { useNavigation } from "../../context/NavigationContext";
import { IS_DEMO_MODE } from "../../config/demo";
import CompUnitsScene from "./components/canvas/CompUnitsScene.tsx";
import { suggestDefaultLayout } from "./components/canvas/layouts/sceneLayouts.ts";
import type { SceneLayoutMode } from "./components/canvas/layouts/sceneLayouts.ts";
import ProcessedClassInfoCard from "./components/info/ProcessedClassInfoCard.tsx";
import DashboardLegend from "./components/legend/DashboardLegend.tsx";
import CanvasNavigationTips from "./components/navigation/CanvasNavigationTips.tsx";
import type { ProcessedClassInstance } from "../../types/ProcessedClassInstance.ts";

const DashboardV2: React.FC = () => {
    const { projectData, isLoadingInitialData, initialDataError, retryLoadInitialData } = useProjectContext();
    const { setCurrentPage } = useNavigation();
    const [selectedCube, setSelectedCube] = useState<string | null>(null);
    const [selectedUnit, setSelectedUnit] = useState<ProcessedClassInstance | null>(null);
    const [vibrationEnabled, setVibrationEnabled] = useState(true);
    const [layoutMode, setLayoutMode] = useState<SceneLayoutMode>(() =>
        projectData ? suggestDefaultLayout(projectData) : "layers",
    );

    useEffect(() => {
        setSelectedCube(null);
        setSelectedUnit(null);
        if (projectData) {
            setLayoutMode(suggestDefaultLayout(projectData));
            const totalClasses =
                (projectData.controllers?.length ?? 0) +
                (projectData.services?.length ?? 0) +
                (projectData.repositories?.length ?? 0) +
                (projectData.entities?.length ?? 0) +
                (projectData.documents?.length ?? 0) +
                (projectData.otherClasses?.length ?? 0) +
                (projectData.testClasses?.length ?? 0);
            setVibrationEnabled(totalClasses <= 250);
        }
    }, [projectData]);

    const handleLayoutModeChange = useCallback((mode: SceneLayoutMode) => {
        setLayoutMode(mode);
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

    if (!projectData) {
        if (isLoadingInitialData) {
            return (
                <div className="flex flex-1 items-center justify-center min-h-[60vh] px-4">
                    <div className="bg-white/90 backdrop-blur border border-gray-border rounded-2xl shadow-xl px-8 py-6 text-swamp-900 font-medium">
                        Loading sample project…
                    </div>
                </div>
            );
        }

        if (initialDataError) {
            return (
                <div className="flex flex-1 items-center justify-center min-h-[60vh] px-4">
                    <div className="bg-white/90 backdrop-blur border border-gray-border rounded-2xl shadow-xl p-8 max-w-md w-full flex flex-col items-center gap-4 text-center">
                        <p className="text-swamp-900 text-sm leading-relaxed">{initialDataError}</p>
                        <button
                            type="button"
                            onClick={retryLoadInitialData}
                            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-bright-turquoise-400 text-white font-semibold shadow-md cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                            Retry
                        </button>
                    </div>
                </div>
            );
        }

        return (
            <div className="flex flex-1 items-center justify-center min-h-[60vh] px-4">
                <div className="bg-white/90 backdrop-blur border border-gray-border rounded-2xl shadow-xl p-8 max-w-md w-full flex flex-col items-center gap-4 text-center">
                    <p className="text-swamp-900 font-medium">No project loaded yet.</p>
                    <p className="text-swamp-700 text-sm">Upload a Spring Boot archive or enter a GitHub repository URL to inspect its 3D architecture.</p>
                    <button
                        type="button"
                        onClick={() => setCurrentPage('load')}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-bright-turquoise-400 text-white font-semibold shadow-md cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                        Analyze a Project
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col min-h-0 max-h-full h-full gap-3">
            {IS_DEMO_MODE && (
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-white/90 backdrop-blur border border-gray-border rounded-xl shadow-sm text-sm">
                    <span className="text-swamp-900">
                        <span className="font-semibold text-primary-dark">Sample Project:</span>{" "}
                        {projectData.projectName} (Spring Boot demo dataset)
                    </span>
                    <button
                        type="button"
                        onClick={() => setCurrentPage('instructions')}
                        className="text-primary-dark font-semibold hover:underline cursor-pointer rounded px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        How to read metrics
                    </button>
                </div>
            )}
            <div className="grid grid-cols-5 grid-rows-8 gap-3 flex-1 min-h-0 max-h-full">
                {/* 1. Legend (Left sidebar) */}
                <div className="row-span-8 bg-white/95 rounded-xl shadow border border-gray-border/70 p-0 flex overflow-hidden">
                    <DashboardLegend />
                </div>

                {/* 2. Canvas Scene (Main area) */}
                <div className="col-span-3 row-span-7 col-start-2 row-start-2 bg-white rounded-xl shadow border border-gray-border/70 overflow-hidden flex">
                    <CompUnitsScene
                        projectData={projectData}
                        selectedCube={selectedCube}
                        setSelectedCube={handleSelectCube}
                        vibrationEnabled={vibrationEnabled}
                        layoutMode={layoutMode}
                        onLayoutModeChange={handleLayoutModeChange}
                    />
                </div>

                {/* 3. Vibration Toggle (Top right) */}
                <div className="col-start-5 row-start-1 bg-white/95 rounded-xl shadow border border-gray-border/70 p-3 flex flex-row items-center justify-center gap-2 min-h-[56px]">
                    <label htmlFor="vibration-toggle" className="flex items-center cursor-pointer">
                        <div className="relative">
                            <input
                                type="checkbox"
                                role="switch"
                                aria-checked={vibrationEnabled}
                                id="vibration-toggle"
                                checked={vibrationEnabled}
                                onChange={e => setVibrationEnabled(e.target.checked)}
                                className="peer sr-only"
                            />
                            <div className={`block w-10 h-6 rounded-full transition-colors duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-swamp-500 peer-focus-visible:ring-offset-2 ${vibrationEnabled ? "bg-swamp-500" : "bg-gray-300"}`}></div>
                            <div
                                className={`dot absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition transform duration-200 ${vibrationEnabled ? "translate-x-4" : ""}`}
                            ></div>
                        </div>
                        <span className="ml-2.5 text-sm font-medium text-swamp-900 select-none">Vibration</span>
                    </label>
                </div>

                {/* 4. Info Card (Right sidebar) */}
                <div className="row-span-7 col-start-5 row-start-2 bg-white/95 rounded-xl shadow border border-gray-border/70 h-full flex flex-col overflow-hidden">
                    <ProcessedClassInfoCard unit={selectedUnit} />
                </div>

                {/* 6. Canvas Navigation Tips (Top bar) */}
                <div className="col-span-3 col-start-2 row-start-1 bg-gradient-to-r from-background-light to-swamp-100 rounded-xl shadow border border-gray-border">
                    <CanvasNavigationTips />
                </div>
            </div>
        </div>
    );
};

export default DashboardV2;