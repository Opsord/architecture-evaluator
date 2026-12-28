import React, { useEffect, useMemo, useState } from "react";
import { Html } from "@react-three/drei";
import { CatmullRomCurve3, ConeGeometry, Quaternion, TubeGeometry, Vector3 } from "three";
import type { DependencyEdge } from "../layouts/types.ts";
import { SELECTION_COLORS, getSceneTheme } from "../../../../../config/visualTokens.ts";

export interface SkybridgeEdge extends DependencyEdge {
    direction: "incoming" | "outgoing" | "other";
    bidirectional: boolean;
}

interface SkybridgeLayerProps {
    edges: SkybridgeEdge[];
    isDark?: boolean;
}

const COLOR_OUTGOING = SELECTION_COLORS.outgoing;
const COLOR_INCOMING = SELECTION_COLORS.incoming;
const COLOR_HOVERED = SELECTION_COLORS.edgeHovered;
const UP_AXIS = new Vector3(0, 1, 0);
const SHARED_CHEVRON_GEOMETRY = new ConeGeometry(0.28, 0.72, 6);
const noopRaycast = () => {};

interface SingleSkybridgeProps {
    edge: SkybridgeEdge;
    isHovered: boolean;
    isDark: boolean;
    onHover: (key: string | null) => void;
}

const SingleSkybridge: React.FC<SingleSkybridgeProps> = React.memo(({ edge, isHovered, isDark, onHover }) => {
    const sceneTheme = getSceneTheme(isDark);
    const { tubeGeometry, chevrons, tooltipPos } = useMemo(() => {
        const fromVec = new Vector3(...edge.from);
        const toVec = new Vector3(...edge.to);
        const distance = fromVec.distanceTo(toVec);
        const arcLift = Math.min(13, Math.max(4.5, distance * 0.26));
        const peakY = Math.max(fromVec.y, toVec.y) + arcLift;

        const lateralOffset = new Vector3(0, 0, 0);
        if (edge.bidirectional) {
            const dir = toVec.clone().sub(fromVec);
            const perp = dir.clone().cross(UP_AXIS);
            if (perp.lengthSq() > 0.0001) {
                perp.normalize().multiplyScalar(Math.min(2.4, Math.max(0.7, distance * 0.08)));
                lateralOffset.copy(perp);
            }
        }

        const c1 = fromVec.clone().lerp(toVec, 0.3).add(lateralOffset);
        c1.y = peakY;
        const c2 = fromVec.clone().lerp(toVec, 0.7).add(lateralOffset);
        c2.y = peakY;

        const curve = new CatmullRomCurve3([fromVec, c1, c2, toVec]);
        const radius = isHovered ? 0.2 : 0.14;
        const geometry = new TubeGeometry(curve, 28, radius, 8, false);

        // Direction markers point from target (dependent) -> source (dependency)
        const markers = [0.35, 0.65].map((t) => {
            const pos = curve.getPoint(t);
            const tangent = curve.getTangent(t).normalize().negate();
            const quat = new Quaternion().setFromUnitVectors(UP_AXIS, tangent);
            return {
                position: pos.toArray() as [number, number, number],
                quaternion: quat,
            };
        });

        const mid = curve.getPoint(0.5);
        return {
            tubeGeometry: geometry,
            chevrons: markers,
            tooltipPos: [mid.x, mid.y + 0.8, mid.z] as [number, number, number],
        };
    }, [edge.from, edge.to, edge.bidirectional, isHovered]);

    useEffect(() => {
        return () => {
            tubeGeometry.dispose();
        };
    }, [tubeGeometry]);

    const color = isHovered
        ? COLOR_HOVERED
        : edge.direction === "incoming"
            ? COLOR_INCOMING
            : COLOR_OUTGOING;

    return (
        <group>
            <mesh
                geometry={tubeGeometry}
                renderOrder={2}
                onPointerOver={(event) => {
                    event.stopPropagation();
                    onHover(edge.key);
                }}
                onPointerOut={() => {
                    onHover(null);
                }}
            >
                <meshStandardMaterial
                    color={color}
                    roughness={0.4}
                    metalness={0.12}
                    emissive={color}
                    emissiveIntensity={isHovered ? 0.35 : 0.12}
                />
            </mesh>
            {chevrons.map((ch, idx) => (
                <mesh
                    key={`${edge.key}-ch-${idx}`}
                    geometry={SHARED_CHEVRON_GEOMETRY}
                    position={ch.position}
                    quaternion={ch.quaternion}
                    raycast={noopRaycast}
                    renderOrder={3}
                >
                    <meshStandardMaterial color={color} roughness={0.35} />
                </mesh>
            ))}
            {isHovered && (
                <Html position={tooltipPos} center style={{ pointerEvents: "none" }}>
                    <div
                        style={{
                            pointerEvents: "none",
                            background: sceneTheme.tooltipBg,
                            color: sceneTheme.tooltipText,
                            border: sceneTheme.tooltipBorder,
                            padding: "2px 8px",
                            borderRadius: "6px",
                            fontSize: "0.78rem",
                            fontWeight: 500,
                            boxShadow: "0 2px 10px rgba(0,0,0,0.22)",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {`Class "${edge.targetLabel}" depends on "${edge.sourceLabel}"`}
                    </div>
                </Html>
            )}
        </group>
    );
});

const SkybridgeLayer: React.FC<SkybridgeLayerProps> = ({ edges, isDark = false }) => {
    const [hoveredKey, setHoveredKey] = useState<string | null>(null);

    useEffect(() => {
        setHoveredKey(null);
    }, [edges]);

    if (edges.length === 0) {
        return null;
    }

    return (
        <group>
            {edges.map((edge) => (
                <SingleSkybridge
                    key={edge.key}
                    edge={edge}
                    isHovered={hoveredKey === edge.key}
                    isDark={isDark}
                    onHover={setHoveredKey}
                />
            ))}
        </group>
    );
};

export default React.memo(SkybridgeLayer);
