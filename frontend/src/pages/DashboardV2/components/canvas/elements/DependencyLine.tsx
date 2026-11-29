import React, { useMemo } from "react";
import { Line, Html } from "@react-three/drei";
import { Vector3, CatmullRomCurve3 } from "three";

const BASE_LINE_WIDTH = 2;
const DENSE_BASE_LINE_WIDTH = 1;
const VIOLATION_LINE_WIDTH = 3;
const DENSE_VIOLATION_LINE_WIDTH = 2;
const CONNECTED_LINE_WIDTH = 5;
const HOVER_LINE_WIDTH = 6;

const COLOR_DEFAULT = "#17474a";
const COLOR_CONNECTED = "#39c6c8";
const COLOR_HOVERED = "#20a8ac";
const COLOR_VIOLATION = "#e53935";
const COLOR_VIOLATION_HOVERED = "#ff1744";
const OPACITY_DEFAULT = 0.14;
const OPACITY_DENSE_DEFAULT = 0.05;
const OPACITY_VIOLATION = 0.75;
const OPACITY_DENSE_VIOLATION = 0.55;
const OPACITY_ACTIVE = 1;

const COLOR_INCOMING = "#ffb347";
const COLOR_OUTGOING = "#6ecb63";

const CURVE_POINTS = 32;
const SAG_FACTOR = 0.15;
const SAG_MIN = 0.8;
const CONTROL1_LERP = 0.33;
const CONTROL2_LERP = 0.66;
const CONTROL_POINT_OFFSET_FRONT = new Vector3(0, -1, 1);
const CONTROL_POINT_OFFSET_UP = new Vector3(0, 1.35, 0);
const UP_AXIS_Z = new Vector3(0, 0, 1);
const UP_AXIS_Y = new Vector3(0, 1, 0);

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
    arcDirection?: "front" | "up";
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
    arcDirection = "front",
}) => {
    const lineKey = `${source}->${target}`;

    const { curvePoints, tooltipPosition } = useMemo(() => {
        const fromVec = new Vector3(...from);
        const toVec = new Vector3(...to);
        const distance = fromVec.distanceTo(toVec);
        const sag = Math.max(SAG_MIN, distance * SAG_FACTOR);
        const baseOffset = arcDirection === "up" ? CONTROL_POINT_OFFSET_UP : CONTROL_POINT_OFFSET_FRONT;
        const offset = baseOffset.clone().multiplyScalar(sag);

        if (bidirectional) {
            const dir = toVec.clone().sub(fromVec);
            const perpAxis = arcDirection === "up" ? UP_AXIS_Y : UP_AXIS_Z;
            const perp = dir.clone().cross(perpAxis);
            if (perp.lengthSq() > 0.0001) {
                perp.normalize().multiplyScalar(Math.min(4, Math.max(0.8, sag * 0.35)));
                offset.add(perp);
            }
        }

        const control1 = fromVec.clone().lerp(toVec, CONTROL1_LERP).add(offset);
        const control2 = fromVec.clone().lerp(toVec, CONTROL2_LERP).add(offset);
        if (arcDirection === "up") {
            const arcPeakY = Math.max(fromVec.y, toVec.y) + Math.min(14, Math.max(4.5, sag * 1.1));
            control1.y = arcPeakY;
            control2.y = arcPeakY;
        }
        const curve = new CatmullRomCurve3([fromVec, control1, control2, toVec]);
        const midpoint = curve.getPoint(0.5);
        return {
            curvePoints: curve.getPoints(CURVE_POINTS).map((v) => v.toArray() as [number, number, number]),
            tooltipPosition: midpoint.toArray() as [number, number, number],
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
                        : COLOR_DEFAULT;
    const opacity =
        isHovered || isConnected
            ? OPACITY_ACTIVE
            : isViolation
                ? dense
                    ? OPACITY_DENSE_VIOLATION
                    : OPACITY_VIOLATION
                : dense
                    ? OPACITY_DENSE_DEFAULT
                    : OPACITY_DEFAULT;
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
            {isHovered && (
                <Html position={tooltipPosition} center style={{ pointerEvents: "none" }}>
                    <div
                        style={{
                            pointerEvents: "none",
                            background: isViolation ? "#fef2f2" : "white",
                            color: isViolation ? "#b91c1c" : "#17474a",
                            border: isViolation ? "1px solid #fecaca" : "none",
                            padding: "2px 8px",
                            borderRadius: "4px",
                            fontSize: "0.8rem",
                            fontWeight: isViolation ? 600 : 400,
                            boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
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
