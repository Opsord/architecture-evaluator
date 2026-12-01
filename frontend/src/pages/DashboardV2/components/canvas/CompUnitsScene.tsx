import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";
import LayerBox from "./elements/LayerBox.tsx";
import ConcentricRing from "./elements/ConcentricRing.tsx";
import DistrictPlatform from "./elements/DistrictPlatform.tsx";
import RadialSectors from "./elements/RadialSectors.tsx";
import CompUnitRow from "./agrupators/CompUnitRow.tsx";
import type { FlaggedCube } from "./agrupators/CompUnitRow.tsx";
import DependencyLinesLayer from "./agrupators/DependencyLinesLayer.tsx";
import type { LineVisibilityMode } from "./agrupators/DependencyLinesLayer.tsx";
import CameraControls from "./controls/CameraControls.tsx";
import type { LayerLabelItem } from "./LayerLabelsOverlay.tsx";
import {
    buildDependencyEdges,
    computeSceneLayout,
    isHexagonalViolation,
} from "./layouts/index.ts";
import type {
    CameraPreset,
    DistrictPlatformSpec,
    ModuleOption,
    SceneBounds,
    SceneLayoutMode,
} from "./layouts/types.ts";
import type { ProjectAnalysisDTO } from "../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../types/ProcessedClassInstance.ts";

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

        if (cameraPreset === "isometric") {
            const boundingRadius = Math.hypot(bounds.width, bounds.depth, bounds.height) / 2;
            const distV = boundingRadius / Math.sin(vFov / 2);
            const distH = boundingRadius / Math.sin(hFov / 2);
            const distance = Math.max(24, distV, distH) * 0.95;

            const requiredFar = Math.max(2500, distance * 4);
            if (perspective.far !== requiredFar) {
                perspective.far = requiredFar;
                perspective.updateProjectionMatrix();
            }

            camera.position.set(
                bounds.centerX + distance * 0.55,
                bounds.centerY + distance * 0.65,
                bounds.centerZ + distance * 0.65,
            );
            if (controls) {
                controls.target.set(bounds.centerX, bounds.centerY, bounds.centerZ);
                controls.update();
            } else {
                camera.lookAt(bounds.centerX, bounds.centerY, bounds.centerZ);
            }
        } else {
            const distForHeight = bounds.height / 2 / Math.tan(vFov / 2);
            const distForWidth = bounds.width / 2 / Math.tan(hFov / 2);
            const distance = Math.max(20, distForHeight, distForWidth) * 1.15;

            const requiredFar = Math.max(2500, distance * 4);
            if (perspective.far !== requiredFar) {
                perspective.far = requiredFar;
                perspective.updateProjectionMatrix();
            }

            camera.position.set(bounds.centerX, bounds.centerY, bounds.maxZ + distance);
            if (controls) {
                controls.target.set(bounds.centerX, bounds.centerY, bounds.centerZ);
                controls.update();
            } else {
                camera.lookAt(bounds.centerX, bounds.centerY, bounds.centerZ);
            }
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
    searchableClasses: SearchableClassItem[];
    unitById: Map<string, ProcessedClassInstance>;
}

interface CompUnitsSceneProps {
    projectData: ProjectAnalysisDTO;
    selectedCube: string | null;
    setSelectedCube: (id: string | null, unit: ProcessedClassInstance | null) => void;
    vibrationEnabled: boolean;
    layoutMode: SceneLayoutMode;
    lineVisibility: LineVisibilityMode;
    selectedModule: string | null;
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

const CompUnitsScene: React.FC<CompUnitsSceneProps> = ({
    projectData,
    selectedCube,
    setSelectedCube,
    vibrationEnabled,
    layoutMode,
    lineVisibility,
    selectedModule,
    cameraResetNonce,
    onSceneMetaChange,
}) => {
    const [hoveredDistrict, setHoveredDistrict] = useState<DistrictPlatformSpec | null>(null);

    const effectiveModule = layoutMode === "concentric" ? selectedModule : null;

    const {
        cubes,
        classPosMap,
        boxes,
        rings,
        platforms,
        sectors = [],
        availableModules = EMPTY_MODULES,
        ringByCubeId,
        rows,
        bounds,
        cameraPreset,
        legendLabels,
    } = useMemo(
        () =>
            computeSceneLayout(projectData, layoutMode, {
                moduleFilter: effectiveModule,
            }),
        [projectData, layoutMode, effectiveModule],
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

    const outwardViolationCount = useMemo(() => {
        if (layoutMode !== "concentric") {
            return null;
        }
        let violations = 0;
        for (const edge of allEdges) {
            if (isHexagonalViolation(ringByCubeId[edge.source], ringByCubeId[edge.target])) {
                violations++;
            }
        }
        return violations;
    }, [allEdges, layoutMode, ringByCubeId]);

    const layerLabelItems = useMemo<LayerLabelItem[]>(() => {
        if (legendLabels && legendLabels.length > 0) {
            return legendLabels;
        }
        return [
            ...rings.map((ring) => ({ label: ring.label, color: ring.color })),
            ...boxes.map((box) => ({ label: box.label })),
        ];
    }, [boxes, legendLabels, rings]);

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
    }, [projectData, layoutMode]);

    const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
    const [contextLost, setContextLost] = useState(false);
    const [isPageVisible, setIsPageVisible] = useState(
        typeof document === "undefined" ? true : document.visibilityState === "visible",
    );

    const handleDistrictHoverStart = useCallback((platform: DistrictPlatformSpec) => {
        setHoveredDistrict(platform);
    }, []);

    const handleDistrictHoverEnd = useCallback((platformId: string) => {
        setHoveredDistrict((prev) => (prev?.id === platformId ? null : prev));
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

    return (
        <div
            className="relative w-full h-full min-h-0 bg-[radial-gradient(ellipse_at_top,_rgba(180,249,237,0.38)_0%,_rgba(243,254,252,0.88)_45%,_rgba(241,252,251,0.96)_100%)]"
            onPointerLeave={() => setHoveredDistrict(null)}
        >
            <Canvas
                className="w-full h-full"
                dpr={[1, 1.5]}
                frameloop={
                    vibrationEnabled && hasVibratingCubes && isPageVisible && !contextLost
                        ? "always"
                        : "demand"
                }
                camera={{ position: [0, 0, 20], fov: 60, near: 0.1, far: 2500 }}
                onCreated={({ gl }) => setCanvasEl(gl.domElement)}
                onPointerMissed={() => {
                    if (selectedCubeRef.current) {
                        setSelectedCube(null, null);
                    }
                }}
            >
                <ambientLight intensity={0.55} />
                <directionalLight position={[5, 10, 7]} intensity={1} />
                <ContextRestoreInvalidator />
                <CameraFitter
                    bounds={bounds}
                    cameraPreset={cameraPreset}
                    fitKey={`${projectVersionRef.current}-${layoutMode}-${effectiveModule ?? "all"}-${cameraResetNonce}`}
                />

                {platforms.map((platform) => (
                    <DistrictPlatform
                        key={platform.id}
                        platform={platform}
                        isHovered={hoveredDistrict?.id === platform.id}
                        onHoverStart={handleDistrictHoverStart}
                        onHoverEnd={handleDistrictHoverEnd}
                    />
                ))}

                {rings.map((ring) => (
                    <ConcentricRing
                        key={`ring-${ring.ringIndex}`}
                        innerRadius={ring.innerRadius}
                        outerRadius={ring.outerRadius}
                        z={ring.z}
                        color={ring.color}
                    />
                ))}

                {sectors.length > 0 && <RadialSectors sectors={sectors} />}

                {boxes.map((box) => (
                    <LayerBox
                        key={`box-${box.rowIdx}`}
                        position={box.boxPos}
                        size={box.boxSize}
                    />
                ))}

                {cubesByRow.map((rowCubes, idx) => (
                    <CompUnitRow
                        key={`row-${idx}`}
                        cubes={rowCubes}
                        onSelectCube={onSelectCube}
                        vibrationEnabled={vibrationEnabled}
                    />
                ))}

                <DependencyLinesLayer
                    allEdges={allEdges}
                    selectedCube={selectedCube}
                    ringByCubeId={layoutMode === "concentric" ? ringByCubeId : undefined}
                    lineVisibility={lineVisibility}
                    arcDirection={cameraPreset === "isometric" ? "up" : "front"}
                />

                <CameraControls cameraPreset={cameraPreset} />
            </Canvas>
            {contextLost && (
                <div
                    role="alert"
                    className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-white/90 backdrop-blur-sm p-6 text-center"
                >
                    <p className="text-base font-semibold text-swamp-900 mb-2">
                        WebGL rendering context was lost.
                    </p>
                    <p className="text-sm text-swamp-700 mb-4">
                        Waiting for the browser to restore the graphics context, or reload the page.
                    </p>
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="px-4 py-2 rounded-lg bg-gradient-to-r from-primary to-bright-turquoise-500 text-white text-sm font-medium hover:brightness-105 transition-all cursor-pointer"
                    >
                        Reload page
                    </button>
                </div>
            )}
            {hoveredDistrict && (
                <div
                    aria-live="polite"
                    className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-20 max-w-[85%] truncate rounded-full bg-white/90 backdrop-blur-md px-3.5 py-1.5 text-xs text-swamp-900 shadow-md border border-bright-turquoise-200/90 flex items-center gap-1.5"
                >
                    <span className="font-semibold text-primary-dark">
                        {hoveredDistrict.breadcrumb.join(" › ")}
                    </span>
                    <span className="text-swamp-600">
                        ({hoveredDistrict.classCount}{" "}
                        {hoveredDistrict.classCount === 1 ? "class" : "classes"})
                    </span>
                </div>
            )}
        </div>
    );
};

export default CompUnitsScene;
