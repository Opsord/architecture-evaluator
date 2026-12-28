import React, { useEffect, useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute } from "three";
import type { SceneBounds } from "../layouts/types.ts";
import { getSceneTheme } from "../../../../../config/visualTokens.ts";

interface BlueprintGridProps {
    bounds: SceneBounds;
    isDark?: boolean;
}

const MINOR_STEP = 4;
const MAJOR_STEP = 16;
const noopRaycast = () => {};

function buildGridGeometry(halfExtent: number, step: number, skipMajor: boolean): BufferGeometry {
    const geometry = new BufferGeometry();
    const positions: number[] = [];
    for (let v = -halfExtent; v <= halfExtent; v += step) {
        if (skipMajor && v % MAJOR_STEP === 0) continue;
        // Line along Z
        positions.push(v, 0, -halfExtent, v, 0, halfExtent);
        // Line along X
        positions.push(-halfExtent, 0, v, halfExtent, 0, v);
    }
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    return geometry;
}

const BlueprintGrid: React.FC<BlueprintGridProps> = ({ bounds, isDark = false }) => {
    const sceneTheme = getSceneTheme(isDark);
    const rawExtent = Math.max(48, Math.max(bounds.width, bounds.depth) * 1.15);
    const halfExtent = Math.ceil(rawExtent / MAJOR_STEP) * MAJOR_STEP;
    const gridY = bounds.minY - 0.55;

    const { minorGeometry, majorGeometry } = useMemo(
        () => ({
            minorGeometry: buildGridGeometry(halfExtent, MINOR_STEP, true),
            majorGeometry: buildGridGeometry(halfExtent, MAJOR_STEP, false),
        }),
        [halfExtent],
    );

    useEffect(() => {
        return () => {
            minorGeometry.dispose();
            majorGeometry.dispose();
        };
    }, [minorGeometry, majorGeometry]);

    return (
        <group position={[bounds.centerX, gridY, bounds.centerZ]}>
            <lineSegments geometry={minorGeometry} raycast={noopRaycast} renderOrder={-5}>
                <lineBasicMaterial
                    color={sceneTheme.gridColor}
                    transparent={true}
                    opacity={sceneTheme.gridMinorOpacity}
                    depthWrite={false}
                />
            </lineSegments>
            <lineSegments geometry={majorGeometry} raycast={noopRaycast} renderOrder={-4}>
                <lineBasicMaterial
                    color={sceneTheme.gridColor}
                    transparent={true}
                    opacity={sceneTheme.gridMajorOpacity}
                    depthWrite={false}
                />
            </lineSegments>
        </group>
    );
};

export default React.memo(BlueprintGrid);
