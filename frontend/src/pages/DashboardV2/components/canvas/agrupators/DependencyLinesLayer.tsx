import React, { useEffect, useMemo, useState } from "react";
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import DependencyLine from "../elements/DependencyLine.tsx";
import SkybridgeLayer from "./SkybridgeLayer.tsx";
import { isHexagonalViolation, isLayerViolation } from "../layouts/index.ts";
import type { CubeLayerInfo, CubeRingInfo, DependencyEdge } from "../layouts/types.ts";

export type LineVisibilityMode = "auto" | "all" | "violations" | "focus";

interface DependencyLinesLayerProps {
    allEdges: DependencyEdge[];
    selectedCube: string | null;
    ringByCubeId?: Record<string, CubeRingInfo>;
    layerByCubeId?: Record<string, CubeLayerInfo>;
    lineVisibility?: LineVisibilityMode;
    arcDirection?: "front" | "up" | "layered";
    useSkybridges?: boolean;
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

const BatchedDenseLines: React.FC<{ lines: RenderDependencyEdge[]; arcDirection: "front" | "up" | "layered" }> =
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
                        ? Math.max(fy, ty) + 5
                        : (fy + ty) / 2;
                const mz = arcDirection === "front" ? (fz + tz) / 2 + 1.5 : (fz + tz) / 2;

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
    layerByCubeId,
    lineVisibility = "auto",
    arcDirection = "up",
    useSkybridges = false,
}) => {
    const [hoveredLine, setHoveredLine] = useState<string | null>(null);

    useEffect(() => {
        setHoveredLine(null);
    }, [selectedCube, lineVisibility, allEdges]);

    const edgeKeySet = useMemo(() => new Set(allEdges.map((edge) => edge.key)), [allEdges]);
    const supportsViolations = Boolean(ringByCubeId || layerByCubeId);

    const lines = useMemo<RenderDependencyEdge[]>(() => {
        const annotate = (
            edge: DependencyEdge,
            direction: "incoming" | "outgoing" | "other",
        ): RenderDependencyEdge => {
            let isViolation = false;
            let violationMessage: string | undefined;

            if (ringByCubeId) {
                const sourceRing = ringByCubeId[edge.source];
                const targetRing = ringByCubeId[edge.target];
                isViolation = isHexagonalViolation(sourceRing, targetRing);
                if (isViolation && sourceRing && targetRing) {
                    const prefix =
                        direction === "outgoing"
                            ? "Outgoing violation"
                            : direction === "incoming"
                                ? "Incoming violation"
                                : "Violation";
                    violationMessage = `${prefix}: "${edge.targetLabel}" (${targetRing.ringLabel}) depends on "${edge.sourceLabel}" (${sourceRing.ringLabel})`;
                }
            } else if (layerByCubeId) {
                const sourceLayer = layerByCubeId[edge.source];
                const targetLayer = layerByCubeId[edge.target];
                isViolation = isLayerViolation(sourceLayer, targetLayer);
                if (isViolation && sourceLayer && targetLayer) {
                    violationMessage = `Reverse layer violation: "${edge.targetLabel}" (${targetLayer.tierLabel}) depends on "${edge.sourceLabel}" (${sourceLayer.tierLabel})`;
                }
            }

            const bidirectional = edgeKeySet.has(`${edge.target}->${edge.source}`);
            return { ...edge, direction, isViolation, violationMessage, bidirectional };
        };

        if (!selectedCube) {
            // In Code City, district roads handle unselected macro relationships
            if (useSkybridges) {
                return [];
            }

            const normalizedVisibility: LineVisibilityMode =
                lineVisibility === "violations" && !supportsViolations ? "auto" : lineVisibility;

            const effectiveMode: Exclude<LineVisibilityMode, "auto"> =
                normalizedVisibility !== "auto"
                    ? normalizedVisibility
                    : allEdges.length > DENSE_EDGE_THRESHOLD
                        ? supportsViolations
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
        if (lineVisibility === "violations" && supportsViolations) {
            return result.filter((edge) => edge.isViolation);
        }
        return result;
    }, [allEdges, edgeKeySet, layerByCubeId, lineVisibility, ringByCubeId, selectedCube, supportsViolations, useSkybridges]);

    if (lines.length === 0) {
        return null;
    }

    if (useSkybridges && selectedCube) {
        return <SkybridgeLayer edges={lines} />;
    }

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
