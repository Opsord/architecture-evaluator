import React, { useEffect, useMemo, useState } from "react";
import { BoxGeometry, CanvasTexture, Color, EdgesGeometry, LinearFilter, PlaneGeometry } from "three";
import type { LayerFloorSpec } from "../layouts/types.ts";
import { CANVAS_FONT_SANS, getSceneTheme } from "../../../../../config/visualTokens.ts";
import { useFontsReady } from "../../../../../hooks/useFontsReady.ts";

export interface LayerFloorProps {
    floor: LayerFloorSpec;
    isDark?: boolean;
    isHovered: boolean;
    onHoverStart: (floor: LayerFloorSpec) => void;
    onHoverEnd: (floorId: string) => void;
}

const UNIT_BOX_GEOMETRY = new BoxGeometry(1, 1, 1);
const UNIT_EDGES_GEOMETRY = new EdgesGeometry(UNIT_BOX_GEOMETRY, 15);
const UNIT_PLANE_GEOMETRY = new PlaneGeometry(1, 1);
const noopRaycast = () => {};

interface FloorLabelData {
    texture: CanvasTexture;
    aspect: number;
}

function createFloorLabelTexture(
    orderLabel: string,
    label: string,
    classCount: number,
    accentColor: string,
    maxAspect: number,
    plateBg: string,
    plateText: string,
): FloorLabelData | null {
    if (typeof document === "undefined") {
        return null;
    }
    const heightPx = 96;
    const maxWidthPx = Math.max(220, Math.min(1024, Math.round(heightPx * maxAspect)));
    const canvas = document.createElement("canvas");
    canvas.width = maxWidthPx;
    canvas.height = heightPx;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
        return null;
    }

    const fullText = `${orderLabel}  ${label.toUpperCase()}  (${classCount})`;
    ctx.font = `700 36px ${CANVAS_FONT_SANS}`;
    const padX = 24;
    const maxTextWidth = maxWidthPx - padX * 2 - 28;
    let display = fullText;
    if (ctx.measureText(display).width > maxTextWidth) {
        while (display.length > 4 && ctx.measureText(`${display}…`).width > maxTextWidth) {
            display = display.slice(0, -1);
        }
        display = `${display}…`;
    }

    const measuredW = Math.ceil(ctx.measureText(display).width + padX * 2 + 28);
    const finalWidthPx = Math.max(180, Math.min(maxWidthPx, measuredW));
    canvas.width = finalWidthPx;

    ctx.clearRect(0, 0, finalWidthPx, heightPx);

    // Subtle pill backing
    ctx.fillStyle = plateBg;
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 12, finalWidthPx - 12, heightPx - 24, 14);
    ctx.fill();
    ctx.stroke();

    // Accent bar
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(18, 28, 10, heightPx - 56, 5);
    ctx.fill();

    ctx.font = `700 36px ${CANVAS_FONT_SANS}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = plateText;
    ctx.fillText(display, 40, heightPx / 2);

    const texture = new CanvasTexture(canvas);
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return { texture, aspect: finalWidthPx / heightPx };
}

const LayerFloor: React.FC<LayerFloorProps> = ({
    floor,
    isDark = false,
    isHovered,
    onHoverStart,
    onHoverEnd,
}) => {
    const { position, size, color, accentColor, label, orderLabel, classCount } = floor;
    const sceneTheme = getSceneTheme(isDark);
    const surfaceColor = useMemo(() => {
        if (!isDark) return color;
        return new Color(accentColor).lerp(new Color("#071f23"), 0.72).getStyle();
    }, [accentColor, color, isDark]);
    const stripDepth = Math.min(1.5, Math.max(1.0, size[2] * 0.14));
    const stripWidth = Math.max(4, size[0] - 1.2);

    const [labelData, setLabelData] = useState<FloorLabelData | null>(null);
    const fontRevision = useFontsReady();

    useEffect(() => {
        const created = createFloorLabelTexture(
            orderLabel,
            label,
            classCount,
            accentColor,
            stripWidth / stripDepth,
            sceneTheme.plateBg,
            sceneTheme.plateText,
        );
        setLabelData(created);
        return () => {
            created?.texture.dispose();
        };
    }, [
        orderLabel,
        label,
        classCount,
        accentColor,
        stripWidth,
        stripDepth,
        sceneTheme.plateBg,
        sceneTheme.plateText,
        fontRevision,
    ]);

    const planeWidth = labelData
        ? Math.min(stripWidth, stripDepth * labelData.aspect)
        : stripWidth;
    const labelX = position[0] - size[0] / 2 + planeWidth / 2 + 0.6;
    const labelY = position[1] + size[1] / 2 + 0.04;
    const labelZ = position[2] + size[2] / 2 - stripDepth / 2 - 0.18;

    return (
        <group>
            <mesh
                position={position}
                scale={size}
                geometry={UNIT_BOX_GEOMETRY}
                renderOrder={-3}
                onPointerOver={(event) => {
                    event.stopPropagation();
                    onHoverStart(floor);
                }}
                onPointerOut={() => {
                    onHoverEnd(floor.id);
                }}
            >
                <meshStandardMaterial
                    color={surfaceColor}
                    transparent={true}
                    opacity={isHovered ? sceneTheme.floorHoverOpacity : sceneTheme.floorOpacity}
                    roughness={0.85}
                    metalness={0.04}
                    depthWrite={false}
                    emissive={isHovered ? accentColor : "#000000"}
                    emissiveIntensity={isHovered ? 0.18 : 0}
                />
            </mesh>
            <lineSegments
                position={position}
                scale={size}
                geometry={UNIT_EDGES_GEOMETRY}
                raycast={noopRaycast}
                renderOrder={-2}
            >
                <lineBasicMaterial
                    color={isHovered ? "#06deba" : accentColor}
                    transparent={true}
                    opacity={isHovered ? 0.95 : 0.6}
                />
            </lineSegments>
            {labelData && (
                <mesh
                    position={[labelX, labelY, labelZ]}
                    rotation={[-Math.PI / 2, 0, 0]}
                    scale={[planeWidth, stripDepth, 1]}
                    geometry={UNIT_PLANE_GEOMETRY}
                    raycast={noopRaycast}
                    renderOrder={-1}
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

export default React.memo(LayerFloor);
