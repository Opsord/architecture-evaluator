import React, { useEffect, useMemo, useState } from "react";
import {
    BufferGeometry,
    CanvasTexture,
    DoubleSide,
    Float32BufferAttribute,
    LinearFilter,
    PlaneGeometry,
} from "three";
import type { ConcentricRingSpec, RadialSectorSpec } from "../layouts/types.ts";
import { CANVAS_FONT_SANS, getSceneTheme } from "../../../../../config/visualTokens.ts";
import { useFontsReady } from "../../../../../hooks/useFontsReady.ts";

interface RadialSectorsProps {
    sectors: RadialSectorSpec[];
    rings?: ConcentricRingSpec[];
    isDark?: boolean;
}

const HEX_APOTHEM_RATIO = Math.cos(Math.PI / 6);
const WALL_HEIGHT_ABOVE_RING = 1.85;
const WALL_BASE_EPSILON = 0.02;
const UNIT_PLANE_GEOMETRY = new PlaneGeometry(1, 1);
const noopRaycast = () => {};

function hexRadiusAtAngle(circumRadius: number, angle: number): number {
    const sector = Math.PI / 3;
    const local = (((angle % sector) + sector) % sector) - Math.PI / 6;
    return (circumRadius * HEX_APOTHEM_RATIO) / Math.cos(local);
}

interface WallSegment {
    rStart: number;
    rEnd: number;
    yBottom: number;
    yTop: number;
}

function buildWallSegmentsForAngle(
    angle: number,
    fallbackOuterRadius: number,
    sortedRings: ConcentricRingSpec[],
): WallSegment[] {
    if (sortedRings.length === 0) {
        const rEnd = hexRadiusAtAngle(fallbackOuterRadius, angle);
        return [
            {
                rStart: 0,
                rEnd,
                yBottom: WALL_BASE_EPSILON,
                yTop: WALL_HEIGHT_ABOVE_RING,
            },
        ];
    }

    const segments: WallSegment[] = [];
    let prevOuter = 0;
    for (let i = 0; i < sortedRings.length; i++) {
        const ring = sortedRings[i];
        const rEnd = hexRadiusAtAngle(ring.outerRadius, angle);
        if (rEnd > prevOuter + 0.001) {
            segments.push({
                rStart: prevOuter,
                rEnd,
                yBottom: ring.topY + WALL_BASE_EPSILON,
                yTop: ring.topY + WALL_HEIGHT_ABOVE_RING,
            });
            prevOuter = rEnd;
        }
    }
    return segments;
}

interface SectorTextureData {
    texture: CanvasTexture;
    aspect: number;
}

function createSectorLabelTexture(
    label: string,
    color: string,
    plateBg: string,
    plateText: string,
): SectorTextureData | null {
    if (typeof document === "undefined") {
        return null;
    }
    const heightPx = 96;
    const maxWidthPx = 560;
    const canvas = document.createElement("canvas");
    canvas.width = maxWidthPx;
    canvas.height = heightPx;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
        return null;
    }

    ctx.font = `700 32px ${CANVAS_FONT_SANS}`;
    const padX = 12;
    const maxTextWidth = maxWidthPx - padX * 2 - 64;
    let display = label;
    if (ctx.measureText(display).width > maxTextWidth) {
        while (display.length > 3 && ctx.measureText(`${display}…`).width > maxTextWidth) {
            display = display.slice(0, -1);
        }
        display = `${display}…`;
    }

    const measuredTextW = Math.ceil(ctx.measureText(display).width);
    const widthPx = Math.max(160, Math.min(maxWidthPx, measuredTextW + padX * 2 + 64));
    canvas.width = widthPx;

    ctx.clearRect(0, 0, widthPx, heightPx);

    const padY = 14;
    const boxW = widthPx - padX * 2;
    const boxH = heightPx - padY * 2;
    const radius = 16;

    ctx.fillStyle = plateBg;
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(padX, padY, boxW, boxH, radius);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(padX + 26, heightPx / 2, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = `700 32px ${CANVAS_FONT_SANS}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = plateText;
    ctx.fillText(display, padX + 48, heightPx / 2);

    const texture = new CanvasTexture(canvas);
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return { texture, aspect: widthPx / heightPx };
}

const SectorLabelPlate: React.FC<{ sector: RadialSectorSpec; plateBg: string; plateText: string }> =
    React.memo(({ sector, plateBg, plateText }) => {
    const labelText = `${sector.label} (${sector.classCount})`;
    const [textureData, setTextureData] = useState<SectorTextureData | null>(null);
    const fontRevision = useFontsReady();

    useEffect(() => {
        const created = createSectorLabelTexture(labelText, sector.color, plateBg, plateText);
        setTextureData(created);
        return () => {
            created?.texture.dispose();
        };
    }, [labelText, sector.color, plateBg, plateText, fontRevision]);

    if (!textureData) {
        return null;
    }

    const midAngle = (sector.startAngle + sector.endAngle) / 2;
    const plateHeight = Math.max(1.8, Math.min(4.2, sector.outerRadius * 0.08));
    const plateWidth = plateHeight * textureData.aspect;

    const radialOffset =
        Math.abs(Math.cos(midAngle)) * (plateWidth / 2) +
        Math.abs(Math.sin(midAngle)) * (plateHeight / 2) +
        2.4;
    const labelRadius = sector.outerRadius + radialOffset;
    const x = Math.cos(midAngle) * labelRadius;
    const z = Math.sin(midAngle) * labelRadius;

    return (
        <mesh
            position={[x, 0.08, z]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[plateWidth, plateHeight, 1]}
            geometry={UNIT_PLANE_GEOMETRY}
            raycast={noopRaycast}
            renderOrder={1}
        >
            <meshBasicMaterial map={textureData.texture} transparent={true} depthWrite={false} />
        </mesh>
    );
});

const EMPTY_RINGS: ConcentricRingSpec[] = [];

const RadialSectors: React.FC<RadialSectorsProps> = ({
    sectors,
    rings = EMPTY_RINGS,
    isDark = false,
}) => {
    const sceneTheme = getSceneTheme(isDark);
    const { wallGeometry, edgeGeometry } = useMemo(() => {
        const wallGeo = new BufferGeometry();
        const edgeGeo = new BufferGeometry();
        if (sectors.length === 0) {
            return { wallGeometry: wallGeo, edgeGeometry: edgeGeo };
        }

        const sortedRings = [...rings].sort((a, b) => a.ringIndex - b.ringIndex);
        const wallPositions: number[] = [];
        const edgePositions: number[] = [];
        let centerTopY: number | null = null;
        let centerBottomY: number | null = null;

        for (const sector of sectors) {
            const cos = Math.cos(sector.startAngle);
            const sin = Math.sin(sector.startAngle);
            const segments = buildWallSegmentsForAngle(
                sector.startAngle,
                sector.outerRadius,
                sortedRings,
            );

            for (let i = 0; i < segments.length; i++) {
                const seg = segments[i];
                const x0 = cos * seg.rStart;
                const z0 = sin * seg.rStart;
                const x1 = cos * seg.rEnd;
                const z1 = sin * seg.rEnd;

                // Two triangles for this stepped wall panel
                wallPositions.push(
                    x0, seg.yBottom, z0,
                    x1, seg.yBottom, z1,
                    x1, seg.yTop, z1,
                    x0, seg.yBottom, z0,
                    x1, seg.yTop, z1,
                    x0, seg.yTop, z0,
                );

                // Top ridge and base seam on the terrace
                edgePositions.push(
                    x0, seg.yTop, z0,
                    x1, seg.yTop, z1,
                    x0, seg.yBottom, z0,
                    x1, seg.yBottom, z1,
                );

                // Vertical step connecting previous terrace wall height to this one
                if (i > 0) {
                    const prev = segments[i - 1];
                    edgePositions.push(
                        x0, prev.yTop, z0,
                        x0, seg.yTop, z0,
                    );
                } else if (centerTopY === null) {
                    centerBottomY = seg.yBottom;
                    centerTopY = seg.yTop;
                }

                // Outer vertical edge at the perimeter of the outermost ring
                if (i === segments.length - 1) {
                    edgePositions.push(
                        x1, seg.yBottom, z1,
                        x1, seg.yTop, z1,
                    );
                }
            }
        }

        if (centerBottomY !== null && centerTopY !== null) {
            edgePositions.push(0, centerBottomY, 0, 0, centerTopY, 0);
        }

        wallGeo.setAttribute("position", new Float32BufferAttribute(wallPositions, 3));
        wallGeo.computeVertexNormals();
        edgeGeo.setAttribute("position", new Float32BufferAttribute(edgePositions, 3));

        return { wallGeometry: wallGeo, edgeGeometry: edgeGeo };
    }, [rings, sectors]);

    useEffect(() => {
        return () => {
            wallGeometry.dispose();
            edgeGeometry.dispose();
        };
    }, [wallGeometry, edgeGeometry]);

    if (sectors.length === 0) {
        return null;
    }

    return (
        <group>
            <mesh geometry={wallGeometry} raycast={noopRaycast} renderOrder={-1}>
                <meshBasicMaterial
                    color={sceneTheme.sectorWallSurface}
                    transparent={true}
                    opacity={0.18}
                    side={DoubleSide}
                    depthWrite={false}
                />
            </mesh>
            <lineSegments geometry={edgeGeometry} raycast={noopRaycast} renderOrder={0}>
                <lineBasicMaterial color={sceneTheme.sectorWallEdge} transparent={true} opacity={0.72} />
            </lineSegments>
            {sectors.map((sector) => (
                <SectorLabelPlate
                    key={sector.id}
                    sector={sector}
                    plateBg={sceneTheme.plateBg}
                    plateText={sceneTheme.plateText}
                />
            ))}
        </group>
    );
};

export default React.memo(RadialSectors);
