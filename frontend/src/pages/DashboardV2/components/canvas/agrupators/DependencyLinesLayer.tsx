import React, { useEffect, useMemo, useState } from "react";
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import DependencyLine from "../elements/DependencyLine.tsx";
import { isHexagonalViolation } from "../layouts/index.ts";
import type { CubeRingInfo, DependencyEdge } from "../layouts/types.ts";

export type LineVisibilityMode = "auto" | "all" | "violations" | "focus";

interface DependencyLinesLayerProps {
    allEdges: DependencyEdge[];
    selectedCube: string | null;
    ringByCubeId?: Record<string, CubeRingInfo>;
    lineVisibility?: LineVisibilityMode;
    arcDirection?: "front" | "up";
}

interface RenderDependencyEdge extends DependencyEdge {
    direction: "incoming" | "outgoing" | "other";
    isViolation: boolean;
    violationMessage?: string;
    bidirectional: boolean;
}

const DENSE_EDGE_THRESHOLD = 80;
const BATCH_EDGE_THRESHOLD = 200;
const noopRaycast = () => {};
const BATCH_DEFAULT_COLOR = new Color("#17474a");
const BATCH_VIOLATION_COLOR = new Color("#e53935");

const BatchedDenseLines: React.FC<{ lines: RenderDependencyEdge[]; arcDirection: "front" | "up" }> =
    React.memo(({ lines, arcDirection }) => {
        const geometry = useMemo(() => {
            const geom = new BufferGeometry();
            const positions: number[] = [];
            const colors: number[] = [];

            for (const line of lines) {
                const [fx, fy, fz] = line.from;
                const [tx, ty, tz] = line.to;
                const mx = (fx + tx) / 2;
                const my =
                    arcDirection === "up"
                        ? Math.max(fy, ty) + 6
                        : (fy + ty) / 2 - 1.5;
                const mz = arcDirection === "up" ? (fz + tz) / 2 : (fz + tz) / 2 + 1.5;

                const col = line.isViolation ? BATCH_VIOLATION_COLOR : BATCH_DEFAULT_COLOR;
                positions.push(fx, fy, fz, mx, my, mz, mx, my, mz, tx, ty, tz);
                colors.push(
                    col.r, col.g, col.b,
                    col.r, col.g, col.b,
                    col.r, col.g, col.b,
                    col.r, col.g, col.b,
                );
            }

            geom.setAttribute("position", new Float32BufferAttribute(positions, 3));
            geom.setAttribute("color", new Float32BufferAttribute(colors, 3));
            return geom;
        }, [lines, arcDirection]);

        useEffect(() => {
            return () => {
                geometry.dispose();
            };
        }, [geometry]);

        return (
            <lineSegments geometry={geometry} raycast={noopRaycast} renderOrder={-1}>
                <lineBasicMaterial vertexColors={true} transparent={true} opacity={0.35} />
            </lineSegments>
        );
    });

const DependencyLinesLayer: React.FC<DependencyLinesLayerProps> = ({
    allEdges,
    selectedCube,
    ringByCubeId,
    lineVisibility = "auto",
    arcDirection = "front",
}) => {
    const [hoveredLine, setHoveredLine] = useState<string | null>(null);

    useEffect(() => {
        setHoveredLine(null);
    }, [selectedCube, lineVisibility, allEdges]);

    const edgeKeySet = useMemo(() => new Set(allEdges.map((edge) => edge.key)), [allEdges]);

    const lines = useMemo<RenderDependencyEdge[]>(() => {
        const annotate = (
            edge: DependencyEdge,
            direction: "incoming" | "outgoing" | "other",
        ): RenderDependencyEdge => {
            const sourceRing = ringByCubeId?.[edge.source];
            const targetRing = ringByCubeId?.[edge.target];
            const isViolation = isHexagonalViolation(sourceRing, targetRing);
            const directionPrefix =
                direction === "outgoing"
                    ? "Outgoing violation"
                    : direction === "incoming"
                        ? "Incoming violation"
                        : "Violation";
            const violationMessage =
                isViolation && sourceRing && targetRing
                    ? `${directionPrefix}: "${edge.targetLabel}" (${targetRing.ringLabel}) depends on "${edge.sourceLabel}" (${sourceRing.ringLabel})`
                    : undefined;
            const bidirectional = edgeKeySet.has(`${edge.target}->${edge.source}`);
            return { ...edge, direction, isViolation, violationMessage, bidirectional };
        };

        if (!selectedCube) {
            const normalizedVisibility: LineVisibilityMode =
                lineVisibility === "violations" && !ringByCubeId ? "auto" : lineVisibility;

            const effectiveMode: Exclude<LineVisibilityMode, "auto"> =
                normalizedVisibility !== "auto"
                    ? normalizedVisibility
                    : allEdges.length > DENSE_EDGE_THRESHOLD
                        ? ringByCubeId
                            ? "violations"
                            : "focus"
                        : "all";

            if (effectiveMode === "focus") {
                return [];
            }

            const annotated = allEdges.map((edge) => annotate(edge, "other"));
            if (effectiveMode === "violations") {
                return annotated.filter((edge) => edge.isViolation);
            }
            return annotated;
        }

        const result: RenderDependencyEdge[] = [];
        for (const edge of allEdges) {
            if (edge.target === selectedCube) {
                result.push(annotate(edge, "outgoing"));
            } else if (edge.source === selectedCube) {
                result.push(annotate(edge, "incoming"));
            }
        }
        if (lineVisibility === "violations" && ringByCubeId) {
            return result.filter((edge) => edge.isViolation);
        }
        return result;
    }, [allEdges, edgeKeySet, lineVisibility, ringByCubeId, selectedCube]);

    if (lines.length === 0) {
        return null;
    }

    // Batch massive unselected edge sets into a single non-raycasted draw call to keep 60fps
    if (!selectedCube && lines.length > BATCH_EDGE_THRESHOLD) {
        return <BatchedDenseLines lines={lines} arcDirection={arcDirection} />;
    }

    const isDense = lines.length > DENSE_EDGE_THRESHOLD;

    return (
        <>
            {lines.map((line) => (
                <DependencyLine
                    key={line.key}
                    from={line.from}
                    to={line.to}
                    source={line.source}
                    target={line.target}
                    sourceLabel={line.sourceLabel}
                    targetLabel={line.targetLabel}
                    isHovered={hoveredLine === line.key}
                    isConnected={selectedCube !== null && (selectedCube === line.source || selectedCube === line.target)}
                    setHoveredLine={setHoveredLine}
                    direction={line.direction}
                    isViolation={line.isViolation}
                    violationMessage={line.violationMessage}
                    dense={isDense}
                    bidirectional={line.bidirectional}
                    arcDirection={arcDirection}
                />
            ))}
        </>
    );
};

export default React.memo(DependencyLinesLayer);
