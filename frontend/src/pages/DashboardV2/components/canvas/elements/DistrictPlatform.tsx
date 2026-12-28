import React, { useEffect, useMemo, useState } from "react";
import { BoxGeometry, CanvasTexture, Color, EdgesGeometry, LinearFilter, PlaneGeometry } from "three";
import type { DistrictPlatformSpec } from "../layouts/types.ts";
import { CANVAS_FONT_SANS, SCENE_PALETTE, getSceneTheme } from "../../../../../config/visualTokens.ts";
import { useFontsReady } from "../../../../../hooks/useFontsReady.ts";

export interface DistrictPlatformProps {
    platform: DistrictPlatformSpec;
    isDark?: boolean;
    isHovered: boolean;
    onHoverStart: (platform: DistrictPlatformSpec) => void;
    onHoverEnd: (platformId: string) => void;
}

const UNIT_BOX_GEOMETRY = new BoxGeometry(1, 1, 1);
const UNIT_EDGES_GEOMETRY = new EdgesGeometry(UNIT_BOX_GEOMETRY, 15);
const UNIT_PLANE_GEOMETRY = new PlaneGeometry(1, 1);
const noopRaycast = () => {};

interface LabelTextureResult {
    texture: CanvasTexture;
    aspect: number;
}

function createDistrictLabelTexture(
    text: string,
    darkText: boolean,
    maxAspectRatio: number,
): LabelTextureResult | null {
    if (typeof document === "undefined") {
        return null;
    }
    const heightPx = 96;
    const maxWidthPx = Math.max(160, Math.min(1024, Math.round(heightPx * maxAspectRatio)));
    const canvas = document.createElement("canvas");
    canvas.width = maxWidthPx;
    canvas.height = heightPx;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
        return null;
    }

    ctx.font = `600 44px ${CANVAS_FONT_SANS}`;
    const padX = 16;
    const maxTextWidth = maxWidthPx - padX * 2;
    let display = text;
    if (ctx.measureText(display).width > maxTextWidth) {
        while (display.length > 3 && ctx.measureText(`${display}…`).width > maxTextWidth) {
            display = display.slice(0, -1);
        }
        display = `${display}…`;
    }

    // Tightly fit canvas width to measured text so the 3D plane never stretches horizontally
    const measuredW = Math.ceil(ctx.measureText(display).width + padX * 2);
    const finalWidthPx = Math.max(128, Math.min(maxWidthPx, measuredW));
    if (finalWidthPx !== canvas.width) {
        canvas.width = finalWidthPx;
    }

    ctx.clearRect(0, 0, finalWidthPx, heightPx);
    ctx.font = `600 44px ${CANVAS_FONT_SANS}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = darkText ? SCENE_PALETTE.inkDark : SCENE_PALETTE.inkLight;
    ctx.fillText(display, padX, heightPx / 2);

    const texture = new CanvasTexture(canvas);
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return { texture, aspect: finalWidthPx / heightPx };
}

const DistrictPlatform: React.FC<DistrictPlatformProps> = ({
    platform,
    isDark = false,
    isHovered,
    onHoverStart,
    onHoverEnd,
}) => {
    const { position, size, color, label, depth, classCount } = platform;
    const sceneTheme = getSceneTheme(isDark);

    const surfaceColor = useMemo(() => {
        if (!isDark) return color;
        if (depth < 0) return sceneTheme.districtBase;
        if (depth === 0) {
            return new Color(color).lerp(new Color("#071f23"), 0.72).getStyle();
        }
        return sceneTheme.districtLevels[Math.min(depth, sceneTheme.districtLevels.length - 1)];
    }, [color, depth, isDark, sceneTheme.districtBase, sceneTheme.districtLevels]);

    const stripDepth = Math.min(1.15, Math.max(0.65, size[2] * 0.14));
    const stripWidth = Math.max(1.5, size[0] - 0.5);
    const labelText = depth <= 0 ? `${label} (${classCount})` : label;
    const darkText = !isDark && depth <= 1;

    const [labelData, setLabelData] = useState<LabelTextureResult | null>(null);
    const fontRevision = useFontsReady();

    useEffect(() => {
        const created = createDistrictLabelTexture(labelText, darkText, stripWidth / stripDepth);
        setLabelData(created);
        return () => {
            created?.texture.dispose();
        };
    }, [labelText, darkText, stripWidth, stripDepth, fontRevision]);

    const planeWidth = labelData
        ? Math.min(stripWidth, stripDepth * labelData.aspect)
        : stripWidth;
    const labelX = position[0] - (stripWidth - planeWidth) / 2;
    const labelY = position[1] + size[1] / 2 + 0.04;
    const labelZ = position[2] + size[2] / 2 - stripDepth / 2 - 0.12;

    return (
        <group>
            <mesh
                position={position}
                scale={size}
                geometry={UNIT_BOX_GEOMETRY}
                renderOrder={-2}
                onPointerOver={(event) => {
                    event.stopPropagation();
                    onHoverStart(platform);
                }}
                onPointerOut={() => {
                    onHoverEnd(platform.id);
                }}
            >
                <meshStandardMaterial
                    color={surfaceColor}
                    roughness={0.85}
                    metalness={0.05}
                    emissive={isHovered ? SCENE_PALETTE.districtEmissiveHover : "#000000"}
                    emissiveIntensity={isHovered ? 0.16 : 0}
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
                    color={isHovered ? SCENE_PALETTE.districtEdgeHover : sceneTheme.districtEdge}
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

export default React.memo(DistrictPlatform);
