import React, { useMemo } from "react";
import { BoxGeometry } from "three";
import type { DistrictRoadSpec } from "../layouts/types.ts";
import { getSceneTheme } from "../../../../../config/visualTokens.ts";

export interface CityRoadsLayerProps {
    roads: DistrictRoadSpec[];
    hoveredRoadId: string | null;
    dimmed?: boolean;
    isDark?: boolean;
    onHoverStart: (road: DistrictRoadSpec) => void;
    onHoverEnd: (roadId: string) => void;
}

const UNIT_BOX_GEOMETRY = new BoxGeometry(1, 1, 1);
const ROAD_HEIGHT = 0.06;
const STRIPE_HEIGHT = 0.02;
const noopRaycast = () => {};

interface RoadSegmentTransform {
    key: string;
    position: [number, number, number];
    length: number;
    rotationY: number;
}

function buildSegmentTransforms(road: DistrictRoadSpec): RoadSegmentTransform[] {
    const segments: RoadSegmentTransform[] = [];
    for (let i = 0; i < road.points.length - 1; i++) {
        const [x1, y1, z1] = road.points[i];
        const [x2, , z2] = road.points[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const length = Math.hypot(dx, dz);
        if (length < 0.05) continue;
        const rotationY = -Math.atan2(dz, dx);
        segments.push({
            key: `${road.id}-seg-${i}`,
            position: [(x1 + x2) / 2, y1 + ROAD_HEIGHT / 2, (z1 + z2) / 2],
            length: length + road.width * 0.45,
            rotationY,
        });
    }
    return segments;
}

const CityRoadMesh: React.FC<{
    road: DistrictRoadSpec;
    isHovered: boolean;
    dimmed: boolean;
    isDark: boolean;
    onHoverStart: (road: DistrictRoadSpec) => void;
    onHoverEnd: (roadId: string) => void;
}> = React.memo(({ road, isHovered, dimmed, isDark, onHoverStart, onHoverEnd }) => {
    const segments = useMemo(() => buildSegmentTransforms(road), [road]);
    const sceneTheme = getSceneTheme(isDark);
    const roadColor = isHovered ? "#06deba" : sceneTheme.roadColor;
    const stripeColor = isHovered ? "#ffffff" : sceneTheme.roadStripe;
    const opacity = dimmed ? 0.22 : isHovered ? 0.96 : 0.78;

    return (
        <group>
            {segments.map((seg) => (
                <group
                    key={seg.key}
                    position={seg.position}
                    rotation={[0, seg.rotationY, 0]}
                >
                    <mesh
                        geometry={UNIT_BOX_GEOMETRY}
                        scale={[seg.length, ROAD_HEIGHT, road.width]}
                        renderOrder={-1}
                        onPointerOver={(event) => {
                            event.stopPropagation();
                            onHoverStart(road);
                        }}
                        onPointerOut={() => {
                            onHoverEnd(road.id);
                        }}
                    >
                        <meshStandardMaterial
                            color={roadColor}
                            roughness={0.82}
                            metalness={0.05}
                            transparent={true}
                            opacity={opacity}
                            depthWrite={!dimmed}
                        />
                    </mesh>
                    <mesh
                        position={[0, ROAD_HEIGHT / 2 + STRIPE_HEIGHT / 2, 0]}
                        geometry={UNIT_BOX_GEOMETRY}
                        scale={[Math.max(0.1, seg.length - road.width * 0.5), STRIPE_HEIGHT, Math.max(0.08, road.width * 0.16)]}
                        raycast={noopRaycast}
                        renderOrder={0}
                    >
                        <meshBasicMaterial
                            color={stripeColor}
                            transparent={true}
                            opacity={dimmed ? 0.18 : 0.85}
                            depthWrite={false}
                        />
                    </mesh>
                </group>
            ))}
        </group>
    );
});

const CityRoadsLayer: React.FC<CityRoadsLayerProps> = ({
    roads,
    hoveredRoadId,
    dimmed = false,
    isDark = false,
    onHoverStart,
    onHoverEnd,
}) => {
    if (roads.length === 0) {
        return null;
    }

    return (
        <group>
            {roads.map((road) => (
                <CityRoadMesh
                    key={road.id}
                    road={road}
                    isHovered={hoveredRoadId === road.id}
                    dimmed={dimmed}
                    isDark={isDark}
                    onHoverStart={onHoverStart}
                    onHoverEnd={onHoverEnd}
                />
            ))}
        </group>
    );
};

export default React.memo(CityRoadsLayer);
