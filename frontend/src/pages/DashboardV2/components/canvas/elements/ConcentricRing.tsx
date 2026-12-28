import React, { useEffect, useMemo, useState } from "react";
import {
    CanvasTexture,
    Color,
    EdgesGeometry,
    ExtrudeGeometry,
    LinearFilter,
    Path,
    PlaneGeometry,
    Shape,
} from "three";
import type { ConcentricRingSpec } from "../layouts/types.ts";
import { CANVAS_FONT_SANS, getSceneTheme } from "../../../../../config/visualTokens.ts";
import { useFontsReady } from "../../../../../hooks/useFontsReady.ts";

export interface ConcentricRingProps {
    ring: ConcentricRingSpec;
    isDark?: boolean;
    isHovered?: boolean;
    onHoverStart?: (ring: ConcentricRingSpec) => void;
    onHoverEnd?: (ringIndex: number) => void;
}

const HEX_SIDES = 6;
const HEX_APOTHEM_RATIO = Math.cos(Math.PI / 6);
const UNIT_PLANE_GEOMETRY = new PlaneGeometry(1, 1);
const noopRaycast = () => {};

function createFlatTopHexShape(radius: number): Shape {
    const shape = new Shape();
    for (let i = 0; i < HEX_SIDES; i++) {
        const angle = (i * Math.PI) / 3;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }
    shape.closePath();
    return shape;
}

function createFlatTopHexHole(radius: number): Path {
    const path = new Path();
    for (let i = HEX_SIDES - 1; i >= 0; i--) {
        const angle = (i * Math.PI) / 3;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (i === HEX_SIDES - 1) path.moveTo(x, y);
        else path.lineTo(x, y);
    }
    path.closePath();
    return path;
}

interface RingLabelData {
    texture: CanvasTexture;
    aspect: number;
}

function createRingLabelTexture(
    orderLabel: string,
    shortLabel: string,
    classCount: number,
    color: string,
    plateBg: string,
    plateText: string,
): RingLabelData | null {
    if (typeof document === "undefined") {
        return null;
    }
    const heightPx = 88;
    const canvas = document.createElement("canvas");
    canvas.width = 520;
    canvas.height = heightPx;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
        return null;
    }

    const text = `${orderLabel} ${shortLabel.toUpperCase()} · ${classCount}`;
    ctx.font = `700 32px ${CANVAS_FONT_SANS}`;
    const measuredW = Math.ceil(ctx.measureText(text).width);
    const widthPx = Math.max(180, Math.min(560, measuredW + 64));
    canvas.width = widthPx;

    ctx.clearRect(0, 0, widthPx, heightPx);

    ctx.fillStyle = plateBg;
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 10, widthPx - 12, heightPx - 20, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(28, heightPx / 2, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = `700 32px ${CANVAS_FONT_SANS}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = plateText;
    ctx.fillText(text, 48, heightPx / 2);

    const texture = new CanvasTexture(canvas);
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return { texture, aspect: widthPx / heightPx };
}

const ConcentricRing: React.FC<ConcentricRingProps> = ({
    ring,
    isDark = false,
    isHovered = false,
    onHoverStart,
    onHoverEnd,
}) => {
    const sceneTheme = getSceneTheme(isDark);
    const {
        ringIndex,
        innerRadius,
        outerRadius,
        baseY,
        topY,
        thickness,
        color,
        orderLabel,
        shortLabel,
        classCount,
    } = ring;

    const safeInner = Math.max(0, innerRadius);

    const { geometry, edgesGeometry } = useMemo(() => {
        const shape = createFlatTopHexShape(outerRadius);
        if (safeInner > 0.1 && safeInner < outerRadius - 0.1) {
            shape.holes.push(createFlatTopHexHole(safeInner));
        }
        const extruded = new ExtrudeGeometry(shape, {
            depth: thickness,
            bevelEnabled: false,
            curveSegments: 1,
        });
        // Rotate so extrusion goes upward along +Y in the XZ plane
        extruded.rotateX(-Math.PI / 2);
        const edges = new EdgesGeometry(extruded, 20);
        return { geometry: extruded, edgesGeometry: edges };
    }, [outerRadius, safeInner, thickness]);

    useEffect(() => {
        return () => {
            geometry.dispose();
            edgesGeometry.dispose();
        };
    }, [geometry, edgesGeometry]);

    const surfaceColor = useMemo(() => {
        const c = new Color(color);
        return c
            .lerp(new Color(sceneTheme.ringSurfaceBlendTarget), sceneTheme.ringSurfaceBlendFactor)
            .getStyle();
    }, [color, sceneTheme.ringSurfaceBlendFactor, sceneTheme.ringSurfaceBlendTarget]);

    const [labelData, setLabelData] = useState<RingLabelData | null>(null);
    const fontRevision = useFontsReady();

    useEffect(() => {
        const created = createRingLabelTexture(
            orderLabel,
            shortLabel,
            classCount,
            color,
            sceneTheme.plateBg,
            sceneTheme.plateText,
        );
        setLabelData(created);
        return () => {
            created?.texture.dispose();
        };
    }, [orderLabel, shortLabel, classCount, color, sceneTheme.plateBg, sceneTheme.plateText, fontRevision]);

    // Front flat edge of the flat-top hexagon sits at z = outerRadius * cos(30deg)
    const frontEdgeZ = outerRadius * HEX_APOTHEM_RATIO;
    const bandWidth = safeInner > 0 ? (outerRadius - safeInner) * HEX_APOTHEM_RATIO : frontEdgeZ;
    const labelHeight = Math.min(2.2, Math.max(1.15, bandWidth * 0.42));
    const labelWidth = labelData ? labelHeight * labelData.aspect : labelHeight * 3.5;
    const labelZ = frontEdgeZ - labelHeight * 0.55 - 0.2;

    return (
        <group>
            <mesh
                position={[0, baseY, 0]}
                geometry={geometry}
                renderOrder={-3}
                onPointerOver={(event) => {
                    event.stopPropagation();
                    onHoverStart?.(ring);
                }}
                onPointerOut={() => {
                    onHoverEnd?.(ringIndex);
                }}
            >
                <meshStandardMaterial
                    color={surfaceColor}
                    roughness={0.8}
                    metalness={0.04}
                    emissive={isHovered ? color : "#000000"}
                    emissiveIntensity={isHovered ? 0.22 : 0}
                />
            </mesh>
            <lineSegments
                position={[0, baseY, 0]}
                geometry={edgesGeometry}
                raycast={noopRaycast}
                renderOrder={-2}
            >
                <lineBasicMaterial
                    color={isHovered ? "#06deba" : color}
                    transparent={true}
                    opacity={isHovered ? 1 : 0.8}
                />
            </lineSegments>
            {labelData && (
                <mesh
                    position={[0, topY + 0.06, labelZ]}
                    rotation={[-Math.PI / 2, 0, 0]}
                    scale={[labelWidth, labelHeight, 1]}
                    geometry={UNIT_PLANE_GEOMETRY}
                    raycast={noopRaycast}
                    renderOrder={1}
                >
                    <meshBasicMaterial
                        map={labelData.texture}
                        transparent={true}
                        depthWrite={false}
                        polygonOffset={true}
                        polygonOffsetFactor={-1}
                        polygonOffsetUnits={-1}
                    />
                </mesh>
            )}
        </group>
    );
};

export default React.memo(ConcentricRing);
