import React, { useState, useMemo, useRef, useEffect } from "react";
import { Html } from "@react-three/drei";
import { BoxGeometry, EdgesGeometry, Group } from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import { SELECTION_COLORS, getCCColor, getSceneTheme } from "../../../../../config/visualTokens.ts";
import { getFileTypeTexture } from "./fileTypeTextures.ts";

const FILE_TYPE_STEREOTYPE: Partial<Record<string, string>> = {
    INTERFACE: "«interface»",
    ABSTRACT_CLASS: "«abstract»",
    RECORD: "«record»",
    ENUM: "«enum»",
    EXCEPTION: "«exception»",
    ANNOTATION: "«annotation»",
};

const COLOR_DEPENDENCY = SELECTION_COLORS.outgoing;
const COLOR_DEPENDENT = SELECTION_COLORS.incoming;
const COLOR_SELECTED = SELECTION_COLORS.selected;
const DEFORMATION_FACTOR = 0.4;
const VIBRATION_FACTOR = 0.1;

const UNIT_BOX_GEOMETRY = new BoxGeometry(1, 1, 1);
const UNIT_EDGES_GEOMETRY = new EdgesGeometry(UNIT_BOX_GEOMETRY, 15);
const UNIT_SCALE: [number, number, number] = [1, 1, 1];
const noopRaycast = () => {};

function hashLabel(label: string): number {
    let hash = 0;
    for (let i = 0; i < label.length; i++) {
        hash = Math.imul(31, hash) + label.charCodeAt(i);
    }
    return hash;
}

function seededUnit(seed: number): number {
    const x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
}

function hashVertexPosition(seed: number, x: number, y: number, z: number): number {
    const qx = Math.round(x * 1000);
    const qy = Math.round(y * 1000);
    const qz = Math.round(z * 1000);
    let h = seed;
    h = Math.imul(h ^ qx, 0x27d4eb2d);
    h = Math.imul(h ^ qy, 0x165667b1);
    h = Math.imul(h ^ qz, 0x9e3779b1);
    return h;
}

function getDeformedBoxGeometry(
    size: [number, number, number],
    lcom: number,
    seed: number,
    minLcom: number = 0,
    maxLcom: number = 1,
): BoxGeometry {
    const normalizedLcom = Math.min(1, Math.max(0, (lcom - minLcom) / (maxLcom - minLcom)));
    const geometry = new BoxGeometry(...size, 2, 2, 2);
    const spikeStrength = normalizedLcom * DEFORMATION_FACTOR;
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        const y = position.getY(i);
        const z = position.getZ(i);
        const vertexSeed = hashVertexPosition(seed, x, y, z);
        const spike = 1 + seededUnit(vertexSeed) * spikeStrength;
        position.setXYZ(i, x * spike, y * spike, z * spike);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}

interface VibrationDriverProps {
    groupRef: React.RefObject<Group | null>;
    position: [number, number, number];
    instability: number;
    phase: number;
}

const VibrationDriver: React.FC<VibrationDriverProps> = ({
    groupRef,
    position,
    instability,
    phase,
}) => {
    useFrame((state) => {
        if (!groupRef.current) {
            return;
        }
        const amplitude = VIBRATION_FACTOR * Math.pow(Math.min(instability, 0.99), 2);
        const t = state.clock.elapsedTime + phase;
        groupRef.current.position.set(
            position[0] + Math.sin(t * 13) * amplitude,
            position[1] + Math.sin(t * 17) * amplitude,
            position[2] + Math.sin(t * 19) * amplitude,
        );
    });
    return null;
};

interface CubeProps {
    id: string;
    position: [number, number, number];
    label: string;
    size?: [number, number, number];
    unit?: ProcessedClassInstance;
    onSelect?: (id: string) => void;
    isSelected?: boolean;
    dimmed?: boolean;
    vibrationEnabled?: boolean;
    isDependency?: boolean;
    isDependent?: boolean;
    isDark?: boolean;
}

const CubeElement: React.FC<CubeProps> = ({
    id,
    position,
    label,
    size = UNIT_SCALE,
    unit,
    onSelect,
    isSelected,
    isDependency,
    isDependent,
    dimmed,
    vibrationEnabled = true,
    isDark = false,
}) => {
    const [hovered, setHovered] = useState(false);
    const invalidate = useThree((state) => state.invalidate);
    const sceneTheme = getSceneTheme(isDark);

    const fileType = unit?.classInstance?.javaFileType;
    const typeTexture = useMemo(() => getFileTypeTexture(fileType), [fileType]);

    const lcom = unit?.classAnalysisInstance?.cohesionMetrics?.lackOfCohesion5 ?? 0;
    const cc = unit?.classAnalysisInstance?.complexityMetrics?.maxMethodMcCabeCC ?? 1;
    const instability = unit?.classAnalysisInstance?.couplingMetrics?.instability ?? 0;

    const groupRef = useRef<Group>(null);
    const shouldVibrate = vibrationEnabled && Math.min(instability, 0.99) > 0.1;
    const phase = useMemo(() => hashLabel(id) * 0.001, [id]);

    const posX = position[0];
    const posY = position[1];
    const posZ = position[2];

    useEffect(() => {
        if (!shouldVibrate && groupRef.current?.position) {
            groupRef.current.position.set(posX, posY, posZ);
            invalidate();
        }
    }, [shouldVibrate, posX, posY, posZ, invalidate]);

    const sizeX = size[0];
    const sizeY = size[1];
    const sizeZ = size[2];

    const geometry = useMemo(() => {
        if (lcom <= 0) {
            return UNIT_BOX_GEOMETRY;
        }
        return getDeformedBoxGeometry([sizeX, sizeY, sizeZ], lcom, hashLabel(id));
    }, [sizeX, sizeY, sizeZ, lcom, id]);

    useEffect(() => {
        if (geometry === UNIT_BOX_GEOMETRY) {
            return;
        }
        return () => {
            geometry.dispose();
        };
    }, [geometry]);

    let color = getCCColor(cc);
    if (isSelected) color = COLOR_SELECTED;
    else if (isDependency) color = COLOR_DEPENDENCY;
    else if (isDependent) color = COLOR_DEPENDENT;
    else if (dimmed) color = sceneTheme.cubeDimmed;

    return (
        <group ref={groupRef} position={position}>
            {shouldVibrate && (
                <VibrationDriver
                    groupRef={groupRef}
                    position={position}
                    instability={instability}
                    phase={phase}
                />
            )}
            <mesh
                geometry={geometry}
                scale={lcom <= 0 ? size : UNIT_SCALE}
                onPointerOver={(event) => {
                    event.stopPropagation();
                    setHovered(true);
                }}
                onPointerOut={() => setHovered(false)}
                onClick={(event) => {
                    event.stopPropagation();
                    onSelect?.(id);
                }}
            >
                <meshStandardMaterial
                    key={typeTexture ? "textured" : "solid"}
                    color={color}
                    map={typeTexture}
                    roughness={0.52}
                    metalness={0.04}
                    transparent={!!dimmed}
                    opacity={dimmed ? sceneTheme.cubeDimmedOpacity : 1}
                    depthWrite={!dimmed}
                />
            </mesh>
            {lcom <= 0 && (
                <lineSegments
                    visible={!dimmed}
                    scale={size}
                    geometry={UNIT_EDGES_GEOMETRY}
                    raycast={noopRaycast}
                >
                    <lineBasicMaterial
                        color={isSelected ? "#06deba" : typeTexture ? sceneTheme.cubeEdgeTextured : sceneTheme.cubeEdge}
                        transparent={true}
                        opacity={isSelected ? 0.95 : typeTexture ? 0.65 : sceneTheme.cubeEdgeOpacity}
                    />
                </lineSegments>
            )}
            {(hovered || isSelected) && (
                <Html position={[0, sizeY / 2 + 0.7, 0]} style={{ pointerEvents: "none" }}>
                    <div
                        style={{
                            pointerEvents: "none",
                            background: sceneTheme.tooltipBg,
                            color: sceneTheme.tooltipText,
                            border: sceneTheme.tooltipBorder,
                            padding: "2px 6px",
                            borderRadius: "4px",
                            fontSize: "0.8rem",
                            boxShadow: "0 2px 8px rgba(0,0,0,0.22)",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {fileType && FILE_TYPE_STEREOTYPE[fileType] && (
                            <span
                                style={{
                                    fontSize: "0.7rem",
                                    color: isDark ? "#38eed0" : "#0e6b70",
                                    marginRight: "4px",
                                    fontWeight: 600,
                                }}
                            >
                                {FILE_TYPE_STEREOTYPE[fileType]}
                            </span>
                        )}
                        {label}
                    </div>
                </Html>
            )}
        </group>
    );
};

function cubePropsEqual(prev: CubeProps, next: CubeProps): boolean {
    const prevSize = prev.size ?? UNIT_SCALE;
    const nextSize = next.size ?? UNIT_SCALE;
    return (
        prev.id === next.id &&
        prev.label === next.label &&
        prev.position[0] === next.position[0] &&
        prev.position[1] === next.position[1] &&
        prev.position[2] === next.position[2] &&
        prevSize[0] === nextSize[0] &&
        prevSize[1] === nextSize[1] &&
        prevSize[2] === nextSize[2] &&
        prev.isSelected === next.isSelected &&
        prev.isDependency === next.isDependency &&
        prev.isDependent === next.isDependent &&
        prev.dimmed === next.dimmed &&
        prev.vibrationEnabled === next.vibrationEnabled &&
        prev.isDark === next.isDark &&
        prev.unit === next.unit &&
        prev.onSelect === next.onSelect
    );
}

export default React.memo(CubeElement, cubePropsEqual);
