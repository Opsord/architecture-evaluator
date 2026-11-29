import React, { useEffect, useMemo, useState } from "react";
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, LinearFilter, PlaneGeometry } from "three";
import type { RadialSectorSpec } from "../layouts/types.ts";

interface RadialSectorsProps {
    sectors: RadialSectorSpec[];
}

const UNIT_PLANE_GEOMETRY = new PlaneGeometry(1, 1);
const noopRaycast = () => {};

interface SectorTextureData {
    texture: CanvasTexture;
    aspect: number;
}

function createSectorLabelTexture(label: string, color: string): SectorTextureData | null {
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

    ctx.font = "700 32px Inter, system-ui, -apple-system, sans-serif";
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

    ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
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

    ctx.font = "700 32px Inter, system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(display, padX + 48, heightPx / 2);

    const texture = new CanvasTexture(canvas);
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return { texture, aspect: widthPx / heightPx };
}

const SectorLabelPlate: React.FC<{ sector: RadialSectorSpec }> = React.memo(({ sector }) => {
    const labelText = `${sector.label} (${sector.classCount})`;
    const [textureData, setTextureData] = useState<SectorTextureData | null>(null);

    useEffect(() => {
        const created = createSectorLabelTexture(labelText, sector.color);
        setTextureData(created);
        return () => {
            created?.texture.dispose();
        };
    }, [labelText, sector.color]);

    if (!textureData) {
        return null;
    }

    const midAngle = (sector.startAngle + sector.endAngle) / 2;
    const plateHeight = Math.max(2.2, Math.min(10, sector.outerRadius * 0.085));
    const plateWidth = plateHeight * textureData.aspect;

    // Directional radial offset so horizontal plates on the left/right never invade Ring 3
    const radialOffset =
        Math.abs(Math.cos(midAngle)) * (plateWidth / 2) +
        Math.abs(Math.sin(midAngle)) * (plateHeight / 2) +
        2.2;
    const labelRadius = sector.outerRadius + radialOffset;
    const x = Math.cos(midAngle) * labelRadius;
    const y = Math.sin(midAngle) * labelRadius;

    return (
        <mesh
            position={[x, y, -2.5]}
            scale={[plateWidth, plateHeight, 1]}
            geometry={UNIT_PLANE_GEOMETRY}
            raycast={noopRaycast}
            renderOrder={1}
        >
            <meshBasicMaterial map={textureData.texture} transparent={true} depthWrite={false} />
        </mesh>
    );
});

const RadialSectors: React.FC<RadialSectorsProps> = ({ sectors }) => {
    const dividerGeometry = useMemo(() => {
        const geometry = new BufferGeometry();
        if (sectors.length === 0) {
            return geometry;
        }
        const positions: number[] = [];
        const z = -3.1;
        for (const sector of sectors) {
            const r = sector.outerRadius + 1.5;
            positions.push(0, 0, z);
            positions.push(Math.cos(sector.startAngle) * r, Math.sin(sector.startAngle) * r, z);
        }
        geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
        return geometry;
    }, [sectors]);

    useEffect(() => {
        return () => {
            dividerGeometry.dispose();
        };
    }, [dividerGeometry]);

    if (sectors.length === 0) {
        return null;
    }

    return (
        <group>
            <lineSegments geometry={dividerGeometry} raycast={noopRaycast} renderOrder={-1}>
                <lineBasicMaterial color="#64748b" transparent={true} opacity={0.4} />
            </lineSegments>
            {sectors.map((sector) => (
                <SectorLabelPlate key={sector.id} sector={sector} />
            ))}
        </group>
    );
};

export default React.memo(RadialSectors);
