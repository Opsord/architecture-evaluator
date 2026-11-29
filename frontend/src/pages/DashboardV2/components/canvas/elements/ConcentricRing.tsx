import React, { useEffect, useMemo } from "react";
import { DoubleSide, RingGeometry } from "three";

export interface ConcentricRingProps {
    innerRadius: number;
    outerRadius: number;
    z: number;
    color: string;
}

const noopRaycast = () => {};

const ConcentricRing: React.FC<ConcentricRingProps> = ({
    innerRadius,
    outerRadius,
    z,
    color,
}) => {
    const borderThickness = Math.max(0.2, outerRadius * 0.01);
    const safeInner = Math.max(0, innerRadius);
    const borderInner = Math.max(0.2, outerRadius - borderThickness);

    const bandGeometry = useMemo(
        () => new RingGeometry(safeInner, outerRadius, 96),
        [safeInner, outerRadius],
    );
    const borderGeometry = useMemo(
        () => new RingGeometry(borderInner, outerRadius, 96),
        [borderInner, outerRadius],
    );

    useEffect(() => {
        return () => {
            bandGeometry.dispose();
        };
    }, [bandGeometry]);

    useEffect(() => {
        return () => {
            borderGeometry.dispose();
        };
    }, [borderGeometry]);

    return (
        <group position={[0, 0, z]}>
            {/* Soft annular band fill */}
            <mesh
                geometry={bandGeometry}
                renderOrder={-3}
                raycast={noopRaycast}
                position={[0, 0, -0.1]}
            >
                <meshBasicMaterial
                    color={color}
                    transparent={true}
                    opacity={0.07}
                    side={DoubleSide}
                    depthWrite={false}
                />
            </mesh>
            {/* Outer perimeter border */}
            <mesh geometry={borderGeometry} renderOrder={-2} raycast={noopRaycast}>
                <meshBasicMaterial
                    color={color}
                    transparent={true}
                    opacity={0.4}
                    side={DoubleSide}
                    depthWrite={false}
                />
            </mesh>
        </group>
    );
};

export default React.memo(ConcentricRing);
