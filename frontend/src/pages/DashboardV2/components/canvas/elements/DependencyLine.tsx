import React, { useMemo } from "react";
import { Line, Html } from "@react-three/drei";
import { Vector3, CatmullRomCurve3, ConeGeometry, Quaternion } from "three";
import { SELECTION_COLORS, getSceneTheme } from "../../../../../config/visualTokens.ts";

const BASE_LINE_WIDTH = 2;
const DENSE_BASE_LINE_WIDTH = 1;
const VIOLATION_LINE_WIDTH = 3;
const DENSE_VIOLATION_LINE_WIDTH = 2;
const CONNECTED_LINE_WIDTH = 4.5;
const HOVER_LINE_WIDTH = 6;

const COLOR_CONNECTED = SELECTION_COLORS.edgeConnected;
const COLOR_HOVERED = SELECTION_COLORS.edgeHovered;
const COLOR_VIOLATION = SELECTION_COLORS.violation;
const COLOR_VIOLATION_HOVERED = SELECTION_COLORS.violationHovered;
const OPACITY_VIOLATION = 0.78;
const OPACITY_DENSE_VIOLATION = 0.58;
const OPACITY_ACTIVE = 1;

const COLOR_INCOMING = SELECTION_COLORS.incoming;
const COLOR_OUTGOING = SELECTION_COLORS.outgoing;

const CURVE_POINTS = 32;
const SAG_FACTOR = 0.15;
const SAG_MIN = 0.8;
const CONTROL1_LERP = 0.33;
const CONTROL2_LERP = 0.66;
const CONTROL_POINT_OFFSET_FRONT = new Vector3(0, -1, 1);
const CONTROL_POINT_OFFSET_UP = new Vector3(0, 1.35, 0);
const UP_AXIS_Z = new Vector3(0, 0, 1);
const UP_AXIS_Y = new Vector3(0, 1, 0);
const SHARED_ARROW_GEOMETRY = new ConeGeometry(0.24, 0.62, 6);
const noopRaycast = () => {};

interface DependencyLineProps {
    from: [number, number, number];
    to: [number, number, number];
    source: string;
    target: string;
    sourceLabel?: string;
    targetLabel?: string;
    isHovered: boolean;
    isConnected: boolean;
    setHoveredLine: React.Dispatch<React.SetStateAction<string | null>>;
    direction?: "incoming" | "outgoing" | "other";
    isViolation?: boolean;
    violationMessage?: string;
    dense?: boolean;
    bidirectional?: boolean;
    arcDirection?: "front" | "up" | "layered";
    isDark?: boolean;
}

const DependencyLine: React.FC<DependencyLineProps> = ({
    from,
    to,
    source,
    target,
    sourceLabel,
    targetLabel,
    isHovered,
    isConnected,
    setHoveredLine,
    direction = "other",
    isViolation = false,
    violationMessage,
    dense = false,
    bidirectional = false,
    arcDirection = "up",
    isDark = false,
}) => {
    const lineKey = `${source}->${target}`;
    const sceneTheme = getSceneTheme(isDark);

    const { curvePoints, tooltipPosition, arrowPosition, arrowQuaternion } = useMemo(() => {
        const fromVec = new Vector3(...from);
        const toVec = new Vector3(...to);
        const distance = fromVec.distanceTo(toVec);
        const sag = Math.max(SAG_MIN, distance * SAG_FACTOR);

        const isLayeredVertical =
            arcDirection === "layered" && Math.abs(fromVec.y - toVec.y) > 1.5;

        const offset = new Vector3();
        if (isLayeredVertical) {
            // Bow slightly outward along +Z/radial so inter-floor lines clear intermediate cubes
            const midXZ = new Vector3((fromVec.x + toVec.x) / 2, 0, (fromVec.z + toVec.z) / 2);
            if (midXZ.lengthSq() > 0.01) {
                midXZ.normalize().multiplyScalar(Math.min(3.5, Math.max(1.2, sag * 0.45)));
                offset.copy(midXZ);
            } else {
                offset.set(0, 0, 1.5);
            }
        } else {
            const baseOffset =
                arcDirection === "front" ? CONTROL_POINT_OFFSET_FRONT : CONTROL_POINT_OFFSET_UP;
            offset.copy(baseOffset).multiplyScalar(sag);
        }

        if (bidirectional) {
            const dir = toVec.clone().sub(fromVec);
            const perpAxis = arcDirection === "front" ? UP_AXIS_Z : UP_AXIS_Y;
            const perp = dir.clone().cross(perpAxis);
            if (perp.lengthSq() > 0.0001) {
                perp.normalize().multiplyScalar(Math.min(4, Math.max(0.8, sag * 0.35)));
                offset.add(perp);
            }
        }

        const control1 = fromVec.clone().lerp(toVec, CONTROL1_LERP).add(offset);
        const control2 = fromVec.clone().lerp(toVec, CONTROL2_LERP).add(offset);
        if (arcDirection === "up" || (arcDirection === "layered" && !isLayeredVertical)) {
            const arcPeakY = Math.max(fromVec.y, toVec.y) + Math.min(12, Math.max(3.5, sag * 0.95));
            control1.y = arcPeakY;
            control2.y = arcPeakY;
        }
        const curve = new CatmullRomCurve3([fromVec, control1, control2, toVec]);
        const midpoint = curve.getPoint(0.5);
        // Arrow points from target (dependent) toward source (dependency)
        const tangent = curve.getTangent(0.5).normalize().negate();
        const quat = new Quaternion().setFromUnitVectors(UP_AXIS_Y, tangent);
        return {
            curvePoints: curve.getPoints(CURVE_POINTS).map((v) => v.toArray() as [number, number, number]),
            tooltipPosition: midpoint.toArray() as [number, number, number],
            arrowPosition: midpoint.toArray() as [number, number, number],
            arrowQuaternion: quat,
        };
    }, [from, to, bidirectional, arcDirection]);

    const color = isViolation
        ? isHovered
            ? COLOR_VIOLATION_HOVERED
            : COLOR_VIOLATION
        : isHovered
            ? COLOR_HOVERED
            : direction === "incoming"
                ? COLOR_INCOMING
                : direction === "outgoing"
                    ? COLOR_OUTGOING
                    : isConnected
                        ? COLOR_CONNECTED
                        : sceneTheme.edgeDefault;
    const opacity =
        isHovered || isConnected
            ? OPACITY_ACTIVE
            : isViolation
                ? dense
                    ? OPACITY_DENSE_VIOLATION
                    : OPACITY_VIOLATION
                : dense
                    ? sceneTheme.edgeDenseOpacity
                    : sceneTheme.edgeDefaultOpacity;
    const width = isHovered
        ? HOVER_LINE_WIDTH
        : isConnected
            ? CONNECTED_LINE_WIDTH
            : isViolation
                ? dense
                    ? DENSE_VIOLATION_LINE_WIDTH
                    : VIOLATION_LINE_WIDTH
                : dense
                    ? DENSE_BASE_LINE_WIDTH
                    : BASE_LINE_WIDTH;

    const showDirectionArrow = isConnected || isHovered || (isViolation && !dense);

    return (
        <group>
            <Line
                points={curvePoints}
                color={color}
                lineWidth={width}
                transparent={true}
                opacity={opacity}
                onPointerOver={(event) => {
                    event.stopPropagation();
                    setHoveredLine(lineKey);
                }}
                onPointerOut={() => {
                    setHoveredLine((prev) => (prev === lineKey ? null : prev));
                }}
            />
            {showDirectionArrow && (
                <mesh
                    geometry={SHARED_ARROW_GEOMETRY}
                    position={arrowPosition}
                    quaternion={arrowQuaternion}
                    raycast={noopRaycast}
                    renderOrder={2}
                >
                    <meshBasicMaterial color={color} transparent={true} opacity={opacity} />
                </mesh>
            )}
            {isHovered && (
                <Html position={tooltipPosition} center style={{ pointerEvents: "none" }}>
                    <div
                        style={{
                            pointerEvents: "none",
                            background: isViolation ? sceneTheme.violationTooltipBg : sceneTheme.tooltipBg,
                            color: isViolation ? sceneTheme.violationTooltipText : sceneTheme.tooltipText,
                            border: isViolation ? sceneTheme.violationTooltipBorder : sceneTheme.tooltipBorder,
                            padding: "2px 8px",
                            borderRadius: "4px",
                            fontSize: "0.8rem",
                            fontWeight: isViolation ? 600 : 400,
                            boxShadow: "0 2px 8px rgba(0,0,0,0.22)",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {violationMessage ?? `Class "${targetLabel ?? target}" depends on "${sourceLabel ?? source}"`}
                    </div>
                </Html>
            )}
        </group>
    );
};

export default React.memo(DependencyLine);
