import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";
import BlueprintGrid from "./elements/BlueprintGrid.tsx";
import LayerFloor from "./elements/LayerFloor.tsx";
import ConcentricRing from "./elements/ConcentricRing.tsx";
import DistrictPlatform from "./elements/DistrictPlatform.tsx";
import RadialSectors from "./elements/RadialSectors.tsx";
import CompUnitRow from "./agrupators/CompUnitRow.tsx";
import type { FlaggedCube } from "./agrupators/CompUnitRow.tsx";
import CityRoadsLayer from "./agrupators/CityRoadsLayer.tsx";
import DependencyLinesLayer from "./agrupators/DependencyLinesLayer.tsx";
import type { LineVisibilityMode } from "./agrupators/DependencyLinesLayer.tsx";
import CameraControls from "./controls/CameraControls.tsx";
import type { LayerLabelItem } from "./LayerLabelsOverlay.tsx";
import {
    buildDependencyEdges,
    buildViolationReport,
    computeSceneLayout,
} from "./layouts/index.ts";
import type {
    CameraPreset,
    ConcentricRingSpec,
    DistrictPlatformSpec,
    DistrictRoadSpec,
    LayerFloorSpec,
    ModuleOption,
    SceneBounds,
    SceneLayoutMode,
    ViolationReport,
} from "./layouts/index.ts";
import type { GitMetadataDTO } from "../../../../types/GitMetadata.ts";
import type { ProjectAnalysisDTO } from "../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../types/ProcessedClassInstance.ts";
import { useTheme } from "../../../../context/ThemeContext.tsx";
import { getSceneTheme } from "../../../../config/visualTokens.ts";

const EMPTY_MODULES: ModuleOption[] = [];

interface OrbitControlsLike {
    target: { set: (x: number, y: number, z: number) => void };
    update: () => void;
}

const CameraFitter: React.FC<{
    bounds: SceneBounds;
    cameraPreset: CameraPreset;
    fitKey: string;
}> = React.memo(({ bounds, cameraPreset, fitKey }) => {
    const camera = useThree((state) => state.camera);
    const controls = useThree((state) => state.controls) as OrbitControlsLike | null;
    const size = useThree((state) => state.size);
    const invalidate = useThree((state) => state.invalidate);
    const lastFittedKeyRef = useRef<string | null>(null);
    const lastAspectRef = useRef<number>(0);
    const controlsSyncedRef = useRef<boolean>(false);

    useEffect(() => {
        if (size.width <= 0 || size.height <= 0) {
            return;
        }
        const aspect = size.width / size.height;
        const keyChanged = lastFittedKeyRef.current !== fitKey;
        const significantAspectChange =
            lastAspectRef.current === 0 || Math.abs(aspect - lastAspectRef.current) > 0.15;
        const controlsJustAttached = !!controls && !controlsSyncedRef.current;

        if (!keyChanged && !significantAspectChange && !controlsJustAttached) {
            return;
        }

        lastFittedKeyRef.current = fitKey;
        lastAspectRef.current = aspect;
        controlsSyncedRef.current = !!controls;

        const perspective = camera as PerspectiveCamera;
        const vFov = ((perspective.fov ?? 60) * Math.PI) / 180;
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

        const boundingRadius = Math.hypot(bounds.width, bounds.depth, bounds.height) / 2;
        const distV = boundingRadius / Math.sin(vFov / 2);
        const distH = boundingRadius / Math.sin(hFov / 2);
        const distance = Math.max(24, distV, distH) * 0.95;

        const requiredFar = Math.max(2500, distance * 4);
        if (perspective.far !== requiredFar) {
            perspective.far = requiredFar;
            perspective.updateProjectionMatrix();
        }

        if (cameraPreset === "layered") {
            camera.position.set(
                bounds.centerX + distance * 0.42,
                bounds.centerY + distance * 0.44,
                bounds.centerZ + distance * 0.78,
            );
        } else if (cameraPreset === "hexagonal") {
            camera.position.set(
                bounds.centerX + distance * 0.14,
                bounds.centerY + distance * 0.76,
                bounds.centerZ + distance * 0.64,
            );
        } else {
            camera.position.set(
                bounds.centerX + distance * 0.55,
                bounds.centerY + distance * 0.65,
                bounds.centerZ + distance * 0.65,
            );
        }

        if (controls) {
            controls.target.set(bounds.centerX, bounds.centerY, bounds.centerZ);
            controls.update();
        } else {
            camera.lookAt(bounds.centerX, bounds.centerY, bounds.centerZ);
        }
        invalidate();
    }, [bounds, camera, cameraPreset, controls, fitKey, invalidate, size.width, size.height]);

    return null;
});

const ContextRestoreInvalidator: React.FC = React.memo(() => {
    const gl = useThree((state) => state.gl);
    const invalidate = useThree((state) => state.invalidate);

    useEffect(() => {
        const domElement = gl.domElement;
        const onRestored = () => invalidate();
        domElement.addEventListener("webglcontextrestored", onRestored);
        return () => {
            domElement.removeEventListener("webglcontextrestored", onRestored);
        };
    }, [gl, invalidate]);

    return null;
});

const ThemeInvalidator: React.FC<{ isDark: boolean }> = React.memo(({ isDark }) => {
    const invalidate = useThree((state) => state.invalidate);

    useEffect(() => {
        invalidate();
    }, [isDark, invalidate]);

    return null;
});

export interface SearchableClassItem {
    id: string;
    name: string;
    packageName: string;
    layer: string;
    unit: ProcessedClassInstance;
}

export interface SceneMetadata {
    availableModules: ModuleOption[];
    layerLabelItems: LayerLabelItem[];
    outwardViolationCount: number | null;
    violationReport: ViolationReport | null;
    searchableClasses: SearchableClassItem[];
    unitById: Map<string, ProcessedClassInstance>;
}

interface CompUnitsSceneProps {
    projectData: ProjectAnalysisDTO;
    projectDisplayName?: string;
    fallbackGitMetadata?: GitMetadataDTO;
    selectedCube: string | null;
    setSelectedCube: (id: string | null, unit: ProcessedClassInstance | null) => void;
    vibrationEnabled: boolean;
    layoutMode: SceneLayoutMode;
    lineVisibility: LineVisibilityMode;
    selectedModule: string | null;
    hoveredHudLayerKey?: string | null;
    cameraResetNonce: number;
    onSceneMetaChange?: (meta: SceneMetadata) => void;
}

export interface CompUnitVisual {
    id: string;
    data: ProcessedClassInstance;
    displayName: string;
    position: [number, number, number];
    size: [number, number, number];
    rowIdx: number;
    isTest?: boolean;
}

interface HoverPillInfo {
    title: string;
    subtitle: string;
}

const CompUnitsScene: React.FC<CompUnitsSceneProps> = ({
    projectData,
    projectDisplayName,
    fallbackGitMetadata,
    selectedCube,
    setSelectedCube,
    vibrationEnabled,
    layoutMode,
    lineVisibility,
    selectedModule,
    hoveredHudLayerKey = null,
    cameraResetNonce,
    onSceneMetaChange,
}) => {
    const { resolvedTheme } = useTheme();
    const isDark = resolvedTheme === "dark";
    const sceneTheme = useMemo(() => getSceneTheme(isDark), [isDark]);

    const [hoveredDistrict, setHoveredDistrict] = useState<DistrictPlatformSpec | null>(null);
    const [hoveredFloor, setHoveredFloor] = useState<LayerFloorSpec | null>(null);
    const [hoveredRing, setHoveredRing] = useState<ConcentricRingSpec | null>(null);
    const [hoveredRoad, setHoveredRoad] = useState<DistrictRoadSpec | null>(null);

    const {
        cubes,
        classPosMap,
        floors,
        rings,
        platforms,
        districtRoads,
        sectors = [],
        availableModules = EMPTY_MODULES,
        ringByCubeId,
        layerByCubeId,
        rows,
        bounds,
        cameraPreset,
        legendLabels,
    } = useMemo(
        () =>
            computeSceneLayout(projectData, layoutMode, {
                moduleFilter: selectedModule,
            }),
        [projectData, layoutMode, selectedModule],
    );

    const allEdges = useMemo(
        () => buildDependencyEdges(cubes, classPosMap),
        [cubes, classPosMap],
    );

    const hasVibratingCubes = useMemo(
        () =>
            cubes.some(
                (cube) =>
                    Math.min(cube.data.classAnalysisInstance?.couplingMetrics?.instability ?? 0, 0.99) > 0.1,
            ),
        [cubes],
    );

    const violationReport = useMemo(
        () =>
            buildViolationReport({
                projectData,
                projectNameOverride: projectDisplayName,
                fallbackGitMetadata,
                layoutMode,
                moduleScope: selectedModule,
                cubes,
                allEdges,
                ringByCubeId,
                layerByCubeId,
            }),
        [
            allEdges,
            cubes,
            fallbackGitMetadata,
            layerByCubeId,
            layoutMode,
            projectData,
            projectDisplayName,
            ringByCubeId,
            selectedModule,
        ],
    );

    const outwardViolationCount = violationReport ? violationReport.totalViolations : null;

    const layerLabelItems = useMemo<LayerLabelItem[]>(() => {
        if (legendLabels && legendLabels.length > 0) {
            return legendLabels;
        }
        return [
            ...rings.map((ring) => ({ key: `ring-${ring.ringIndex}`, label: ring.label, color: ring.color })),
            ...floors.map((floor) => ({ key: floor.id, label: floor.label, color: floor.accentColor })),
        ];
    }, [floors, legendLabels, rings]);

    const { searchableClasses, unitById } = useMemo(() => {
        const list: SearchableClassItem[] = [];
        const map = new Map<string, ProcessedClassInstance>();
        for (const cube of cubes) {
            map.set(cube.id, cube.data);
            const ci = cube.data.classInstance;
            list.push({
                id: cube.id,
                name: ci?.name ?? cube.displayName,
                packageName: ci?.packageName && ci.packageName !== "default" ? ci.packageName : "",
                layer: ci?.layerAnnotation ?? "UNKNOWN",
                unit: cube.data,
            });
        }
        list.sort((a, b) => a.name.localeCompare(b.name));
        return { searchableClasses: list, unitById: map };
    }, [cubes]);

    useEffect(() => {
        onSceneMetaChange?.({
            availableModules,
            layerLabelItems,
            outwardViolationCount,
            violationReport,
            searchableClasses,
            unitById,
        });
    }, [
        availableModules,
        layerLabelItems,
        onSceneMetaChange,
        outwardViolationCount,
        searchableClasses,
        unitById,
        violationReport,
    ]);

    const cubesByRow = useMemo(() => {
        const selected = selectedCube ? cubes.find((c) => c.id === selectedCube) : undefined;
        const dependencySet = new Set(selected?.data.classInstance?.classDependencies ?? []);
        const dependentSet = new Set(selected?.data.classInstance?.dependentClasses ?? []);
        if (selectedCube) {
            for (const cube of cubes) {
                if ((cube.data.classInstance?.classDependencies ?? []).includes(selectedCube)) {
                    dependentSet.add(cube.id);
                }
            }
        }

        const buckets: FlaggedCube[][] = rows.map(() => []);
        for (const cube of cubes) {
            const isSelected = selectedCube === cube.id;
            const isDependency = selectedCube ? dependencySet.has(cube.id) : false;
            const isDependent = selectedCube ? dependentSet.has(cube.id) : false;
            const bucket = buckets[cube.rowIdx];
            if (bucket) {
                bucket.push({
                    ...cube,
                    isSelected,
                    isDependency,
                    isDependent,
                    dimmed: !!selectedCube && !isSelected && !isDependency && !isDependent,
                });
            }
        }

        return buckets;
    }, [cubes, rows, selectedCube]);

    const selectedCubeRef = useRef<string | null>(selectedCube);
    selectedCubeRef.current = selectedCube;

    const projectVersionRef = useRef<number>(0);
    const lastProjectDataRef = useRef<ProjectAnalysisDTO>(projectData);
    if (lastProjectDataRef.current !== projectData) {
        lastProjectDataRef.current = projectData;
        projectVersionRef.current += 1;
    }

    useEffect(() => {
        setHoveredDistrict(null);
        setHoveredFloor(null);
        setHoveredRing(null);
        setHoveredRoad(null);
    }, [projectData, layoutMode, selectedModule]);

    const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
    const [contextLost, setContextLost] = useState(false);
    const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
    const [isPageVisible, setIsPageVisible] = useState(
        typeof document === "undefined" ? true : document.visibilityState === "visible",
    );

    useEffect(() => {
        if (!isDraggingCanvas) {
            return;
        }
        const handleWindowPointerUp = () => setIsDraggingCanvas(false);
        window.addEventListener("pointerup", handleWindowPointerUp);
        window.addEventListener("pointercancel", handleWindowPointerUp);
        return () => {
            window.removeEventListener("pointerup", handleWindowPointerUp);
            window.removeEventListener("pointercancel", handleWindowPointerUp);
        };
    }, [isDraggingCanvas]);

    const handleDistrictHoverStart = useCallback((platform: DistrictPlatformSpec) => {
        setHoveredDistrict(platform);
    }, []);

    const handleDistrictHoverEnd = useCallback((platformId: string) => {
        setHoveredDistrict((prev) => (prev?.id === platformId ? null : prev));
    }, []);

    const handleFloorHoverStart = useCallback((floor: LayerFloorSpec) => {
        setHoveredFloor(floor);
    }, []);

    const handleFloorHoverEnd = useCallback((floorId: string) => {
        setHoveredFloor((prev) => (prev?.id === floorId ? null : prev));
    }, []);

    const handleRingHoverStart = useCallback((ring: ConcentricRingSpec) => {
        setHoveredRing(ring);
    }, []);

    const handleRingHoverEnd = useCallback((ringIndex: number) => {
        setHoveredRing((prev) => (prev?.ringIndex === ringIndex ? null : prev));
    }, []);

    const handleRoadHoverStart = useCallback((road: DistrictRoadSpec) => {
        setHoveredRoad(road);
    }, []);

    const handleRoadHoverEnd = useCallback((roadId: string) => {
        setHoveredRoad((prev) => (prev?.id === roadId ? null : prev));
    }, []);

    useEffect(() => {
        const handleVisibilityChange = () => {
            setIsPageVisible(document.visibilityState === "visible");
        };
        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () => {
            document.removeEventListener("visibilitychange", handleVisibilityChange);
        };
    }, []);

    useEffect(() => {
        if (!canvasEl) {
            return;
        }
        const handleContextLost = (event: Event) => {
            event.preventDefault();
            setContextLost(true);
        };
        const handleContextRestored = () => {
            setContextLost(false);
        };
        canvasEl.addEventListener("webglcontextlost", handleContextLost);
        canvasEl.addEventListener("webglcontextrestored", handleContextRestored);
        return () => {
            canvasEl.removeEventListener("webglcontextlost", handleContextLost);
            canvasEl.removeEventListener("webglcontextrestored", handleContextRestored);
        };
    }, [canvasEl]);

    const onSelectCube = useCallback(
        (id: string) => {
            if (id === selectedCubeRef.current) {
                setSelectedCube(null, null);
                return;
            }
            const unit = unitById.get(id) ?? null;
            setSelectedCube(id, unit);
        },
        [unitById, setSelectedCube],
    );

    const hoverPill: HoverPillInfo | null = useMemo(() => {
        if (hoveredRoad) {
            return {
                title: `${hoveredRoad.fromLabel} ↔ ${hoveredRoad.toLabel}`,
                subtitle: `${hoveredRoad.totalCount} deps (${hoveredRoad.forwardCount} → / ${hoveredRoad.backwardCount} ←)`,
            };
        }
        if (hoveredDistrict) {
            return {
                title: hoveredDistrict.breadcrumb.join(" › "),
                subtitle: `(${hoveredDistrict.classCount} ${hoveredDistrict.classCount === 1 ? "class" : "classes"})`,
            };
        }
        if (hoveredFloor) {
            return {
                title: `${hoveredFloor.orderLabel} ${hoveredFloor.label}`,
                subtitle: `(${hoveredFloor.classCount} ${hoveredFloor.classCount === 1 ? "class" : "classes"})`,
            };
        }
        if (hoveredRing) {
            return {
                title: `${hoveredRing.orderLabel} ${hoveredRing.shortLabel}`,
                subtitle: `(${hoveredRing.classCount} ${hoveredRing.classCount === 1 ? "class" : "classes"})`,
            };
        }
        return null;
    }, [hoveredDistrict, hoveredFloor, hoveredRing, hoveredRoad]);

    const showCityRoads =
        layoutMode === "codeCity" && districtRoads.length > 0 && lineVisibility !== "focus";

    return (
        <div
            className={`relative w-full h-full min-h-0 ${
                isDraggingCanvas ? "cursor-grabbing" : "cursor-grab"
            } bg-[radial-gradient(ellipse_at_top,_rgba(180,249,237,0.38)_0%,_rgba(243,254,252,0.88)_45%,_rgba(241,252,251,0.96)_100%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(6,222,186,0.14)_0%,_rgba(7,31,35,0.96)_45%,_rgba(4,22,25,1)_100%)] transition-colors duration-200`}
            onPointerDown={() => setIsDraggingCanvas(true)}
            onPointerUp={() => setIsDraggingCanvas(false)}
            onPointerCancel={() => setIsDraggingCanvas(false)}
            onPointerLeave={() => {
                setHoveredDistrict(null);
                setHoveredFloor(null);
                setHoveredRing(null);
                setHoveredRoad(null);
            }}
        >
            <Canvas
                className="w-full h-full"
                dpr={[1, 1.5]}
                frameloop={
                    vibrationEnabled && hasVibratingCubes && isPageVisible && !contextLost
                        ? "always"
                        : "demand"
                }
                camera={{ position: [0, 20, 20], fov: 60, near: 0.1, far: 2500 }}
                onCreated={({ gl }) => setCanvasEl(gl.domElement)}
                onPointerMissed={() => {
                    if (selectedCubeRef.current) {
                        setSelectedCube(null, null);
                    }
                }}
            >
                {/* Soft 3-point architectural blueprint lighting (no heavy shadow maps) */}
                <hemisphereLight args={[sceneTheme.hemiSky, sceneTheme.hemiGround, sceneTheme.hemiIntensity]} />
                <directionalLight position={[18, 32, 22]} intensity={sceneTheme.keyLightIntensity} color="#ffffff" />
                <directionalLight position={[-20, 14, -18]} intensity={sceneTheme.fillLightIntensity} color={sceneTheme.fillLightColor} />

                <ContextRestoreInvalidator />
                <ThemeInvalidator isDark={isDark} />
                <CameraFitter
                    bounds={bounds}
                    cameraPreset={cameraPreset}
                    fitKey={`${projectVersionRef.current}-${layoutMode}-${selectedModule ?? "all"}-${cameraResetNonce}`}
                />

                <BlueprintGrid bounds={bounds} isDark={isDark} />

                {floors.map((floor) => (
                    <LayerFloor
                        key={floor.id}
                        floor={floor}
                        isDark={isDark}
                        isHovered={hoveredFloor?.id === floor.id || hoveredHudLayerKey === floor.id}
                        onHoverStart={handleFloorHoverStart}
                        onHoverEnd={handleFloorHoverEnd}
                    />
                ))}

                {platforms.map((platform) => (
                    <DistrictPlatform
                        key={platform.id}
                        platform={platform}
                        isDark={isDark}
                        isHovered={hoveredDistrict?.id === platform.id}
                        onHoverStart={handleDistrictHoverStart}
                        onHoverEnd={handleDistrictHoverEnd}
                    />
                ))}

                {showCityRoads && (
                    <CityRoadsLayer
                        roads={districtRoads}
                        hoveredRoadId={hoveredRoad?.id ?? null}
                        dimmed={selectedCube !== null}
                        isDark={isDark}
                        onHoverStart={handleRoadHoverStart}
                        onHoverEnd={handleRoadHoverEnd}
                    />
                )}

                {rings.map((ring) => (
                    <ConcentricRing
                        key={`ring-${ring.ringIndex}`}
                        ring={ring}
                        isDark={isDark}
                        isHovered={
                            hoveredRing?.ringIndex === ring.ringIndex ||
                            hoveredHudLayerKey === `ring-${ring.ringIndex}`
                        }
                        onHoverStart={handleRingHoverStart}
                        onHoverEnd={handleRingHoverEnd}
                    />
                ))}

                {sectors.length > 0 && <RadialSectors sectors={sectors} rings={rings} isDark={isDark} />}

                {cubesByRow.map((rowCubes, idx) => (
                    <CompUnitRow
                        key={`row-${idx}`}
                        cubes={rowCubes}
                        onSelectCube={onSelectCube}
                        vibrationEnabled={vibrationEnabled}
                        isDark={isDark}
                    />
                ))}

                <DependencyLinesLayer
                    allEdges={allEdges}
                    selectedCube={selectedCube}
                    ringByCubeId={layoutMode === "concentric" ? ringByCubeId : undefined}
                    layerByCubeId={layoutMode === "layers" ? layerByCubeId : undefined}
                    lineVisibility={lineVisibility}
                    arcDirection={layoutMode === "layers" ? "layered" : "up"}
                    useSkybridges={layoutMode === "codeCity"}
                    isDark={isDark}
                />

                <CameraControls cameraPreset={cameraPreset} />
            </Canvas>
            {contextLost && (
                <div
                    role="alert"
                    className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-white/90 dark:bg-swamp-950/92 backdrop-blur-sm p-6 text-center"
                >
                    <p className="text-base font-semibold text-swamp-900 dark:text-swamp-50 mb-2">
                        WebGL rendering context was lost.
                    </p>
                    <p className="text-sm text-swamp-700 dark:text-swamp-200 mb-4">
                        Waiting for the browser to restore the graphics context, or reload the page.
                    </p>
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="px-4 py-2 rounded-xl bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 text-sm font-semibold shadow-xs hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                    >
                        Reload page
                    </button>
                </div>
            )}
            {hoverPill && (
                <div
                    aria-live="polite"
                    className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-20 max-w-[85%] truncate rounded-full bg-white/90 dark:bg-swamp-950/92 backdrop-blur-md px-3.5 py-1.5 text-xs text-swamp-900 dark:text-swamp-100 shadow-md border border-bright-turquoise-200/90 dark:border-swamp-700 flex items-center gap-1.5"
                >
                    <span className="font-semibold text-primary-dark dark:text-bright-turquoise-400">{hoverPill.title}</span>
                    <span className="text-swamp-600 dark:text-swamp-300">{hoverPill.subtitle}</span>
                </div>
            )}
        </div>
    );
};

export default CompUnitsScene;
