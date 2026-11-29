import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { HexagonalRole } from "../../../../../types/analysis/ArchitecturalSignals.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";
import type {
    ConcentricRingSpec,
    CubeRingInfo,
    HexagonalRingIndex,
    LayoutBox,
    LayoutOptions,
    ModuleOption,
    RadialSectorSpec,
    SceneLayoutResult,
} from "./types.ts";
import {
    DEFORMATION_FACTOR,
    MAX_SIZE,
    allocateUniqueId,
    computeSceneBounds,
    disambiguateDisplayNames,
    extractPackageName,
    extractRelativeModuleSegments,
    findEffectiveModulePrefix,
    getAllUnits,
    getCubeSize,
    getRawDisplayName,
    inferHexagonalRole,
    isTestUnit,
    layoutWrappedGroup,
} from "./shared.ts";
import type { ModulePrefixInfo } from "./shared.ts";

const TRACK_RADIAL_STEP = MAX_SIZE * (1 + DEFORMATION_FACTOR) + 1.4;
const TRACK_ARC_STEP = MAX_SIZE * (1 + DEFORMATION_FACTOR) + 1.4;
const BAND_RADIAL_GAP = 4.2;
const EMPTY_BAND_THICKNESS = 1.6;
const EMPTY_BAND_GAP = 1.5;

const RING_COLORS: Record<HexagonalRingIndex, string> = {
    0: "#14b8a6", // Core / Domain
    1: "#6366f1", // Application (Use Cases / Services)
    2: "#0ea5e9", // Ports (Inbound / Outbound Interfaces)
    3: "#94a3b8", // Adapters & Infrastructure
};

const RING_SHORT_LABELS: Record<HexagonalRingIndex, string> = {
    0: "Domain",
    1: "Application",
    2: "Ports",
    3: "Adapters",
};

const SECTOR_ACCENT_COLORS = [
    "#0284c7", // sky-600
    "#0d9488", // teal-600
    "#4f46e5", // indigo-600
    "#d97706", // amber-600
    "#db2777", // pink-600
    "#7c3aed", // violet-600
    "#059669", // emerald-600
    "#475569", // slate-600
];

interface RoleItem {
    unit: ProcessedClassInstance;
    role: HexagonalRole;
}

interface SectorBucket {
    key: string;
    label: string;
    color: string;
    domain: RoleItem[];
    application: RoleItem[];
    ports: RoleItem[];
    adapters: RoleItem[];
    totalCount: number;
    startAngle: number;
    endAngle: number;
}

function sortUnitsByPackageAndSize(units: ProcessedClassInstance[]): ProcessedClassInstance[] {
    return [...units].sort((a, b) => {
        const pkgA = extractPackageName(a);
        const pkgB = extractPackageName(b);
        const pkgCmp = pkgA.localeCompare(pkgB);
        if (pkgCmp !== 0) return pkgCmp;
        return (b.classInstance?.linesOfCode ?? 0) - (a.classInstance?.linesOfCode ?? 0);
    });
}

function isPortRole(role: HexagonalRole): boolean {
    return role === "PORT" || role === "INBOUND_PORT" || role === "OUTBOUND_PORT";
}

function extractModuleSegment(
    unit: ProcessedClassInstance,
    prefixInfo: ModulePrefixInfo,
    depthOffset = 0,
): string {
    const rel = extractRelativeModuleSegments(unit, prefixInfo);
    if (rel.length > depthOffset) {
        return rel[depthOffset];
    }
    return "(root)";
}

function addCubeToConcentricScene(
    unit: ProcessedClassInstance,
    role: HexagonalRole,
    position: [number, number, number],
    groupKey: string,
    index: number,
    rowIdx: number,
    ringIndex: HexagonalRingIndex,
    usedIds: Set<string>,
    rawNameCounts: Map<string, number>,
    cubes: CompUnitVisual[],
    rowCubes: CompUnitVisual[],
    classPosMap: Record<string, [number, number, number]>,
    ringByCubeId: Record<string, CubeRingInfo>,
) {
    const size = getCubeSize(unit);
    const rawDisplayName = getRawDisplayName(unit, groupKey, index);
    const rawId = unit.classInstance?.qualifiedName?.trim() || rawDisplayName;
    const id = allocateUniqueId(rawId, usedIds);
    rawNameCounts.set(rawDisplayName, (rawNameCounts.get(rawDisplayName) ?? 0) + 1);

    const cubeInfo: CompUnitVisual = {
        id,
        data: unit,
        displayName: rawDisplayName,
        position,
        size,
        rowIdx,
    };
    cubes.push(cubeInfo);
    rowCubes.push(cubeInfo);
    classPosMap[id] = position;
    ringByCubeId[id] = {
        ringIndex,
        ringLabel: RING_SHORT_LABELS[ringIndex],
        role,
        isPort: isPortRole(role),
    };
}

const LAYER_SUBPACKAGE_NAMES = new Set([
    "domain", "application", "app", "port", "ports", "adapter", "adapters",
    "infrastructure", "infra", "web", "rest", "persistence", "controller",
    "controllers", "service", "services", "repository", "repositories",
    "model", "models", "dto", "dtos", "entity", "entities", "usecase", "usecases",
]);

const MAX_RADIAL_SECTORS = 12;

function trackCapacityForChord(radius: number, angularSpan: number, fullCircle: boolean): number {
    if (radius <= TRACK_ARC_STEP / 2) {
        return 1;
    }
    const minAngleStep = 2 * Math.asin(Math.min(0.99, TRACK_ARC_STEP / (2 * radius)));
    if (fullCircle) {
        return Math.max(1, Math.floor((2 * Math.PI) / minAngleStep));
    }
    return Math.max(1, Math.floor(angularSpan / minAngleStep));
}

function placeInAnnularBand(
    items: RoleItem[],
    startRadius: number,
    z: number,
    startAngle: number,
    endAngle: number,
    groupKey: string,
    rowIdx: number,
    ringIndex: HexagonalRingIndex,
    usedIds: Set<string>,
    rawNameCounts: Map<string, number>,
    cubes: CompUnitVisual[],
    rowCubes: CompUnitVisual[],
    classPosMap: Record<string, [number, number, number]>,
    ringByCubeId: Record<string, CubeRingInfo>,
): number {
    if (items.length === 0) {
        return startRadius;
    }

    const sortedUnits = sortUnitsByPackageAndSize(items.map((it) => it.unit));
    const roleByUnit = new Map(items.map((it) => [it.unit, it.role]));
    const angularSpan = Math.abs(endAngle - startAngle);
    const fullCircle = Math.abs(angularSpan - 2 * Math.PI) < 0.001;

    let cursor = 0;
    let currentRadius = startRadius;
    let lastUsedRadius = startRadius;

    if (currentRadius === 0 && cursor < sortedUnits.length) {
        const unit = sortedUnits[cursor];
        addCubeToConcentricScene(
            unit,
            roleByUnit.get(unit) ?? "DOMAIN",
            [0, 0, z],
            groupKey,
            cursor,
            rowIdx,
            ringIndex,
            usedIds,
            rawNameCounts,
            cubes,
            rowCubes,
            classPosMap,
            ringByCubeId,
        );
        cursor++;
        lastUsedRadius = 0;
        currentRadius = TRACK_RADIAL_STEP;
    }

    while (cursor < sortedUnits.length) {
        const capacity = trackCapacityForChord(currentRadius, angularSpan, fullCircle);
        const remaining = sortedUnits.length - cursor;
        const countOnTrack = Math.min(capacity, remaining);

        for (let i = 0; i < countOnTrack; i++) {
            const unit = sortedUnits[cursor];
            const angle = fullCircle
                ? startAngle + (i / countOnTrack) * 2 * Math.PI
                : startAngle + ((i + 0.5) / countOnTrack) * (endAngle - startAngle);
            const x = Math.cos(angle) * currentRadius;
            const y = Math.sin(angle) * currentRadius;
            addCubeToConcentricScene(
                unit,
                roleByUnit.get(unit) ?? "DOMAIN",
                [x, y, z],
                groupKey,
                cursor,
                rowIdx,
                ringIndex,
                usedIds,
                rawNameCounts,
                cubes,
                rowCubes,
                classPosMap,
                ringByCubeId,
            );
            cursor++;
        }

        lastUsedRadius = currentRadius;
        currentRadius += TRACK_RADIAL_STEP;
    }

    return lastUsedRadius;
}

function assignRoleToSector(sector: SectorBucket, item: RoleItem) {
    sector.totalCount++;
    switch (item.role) {
        case "DOMAIN":
            sector.domain.push(item);
            break;
        case "APPLICATION":
            sector.application.push(item);
            break;
        case "INBOUND_PORT":
        case "OUTBOUND_PORT":
        case "PORT":
            sector.ports.push(item);
            break;
        case "DRIVING_ADAPTER":
        case "DRIVEN_ADAPTER":
            sector.adapters.push(item);
            break;
        default:
            sector.domain.push({ unit: item.unit, role: "DOMAIN" });
            break;
    }
}

function buildSectorBuckets(
    nonTestItems: RoleItem[],
    prefixInfo: ModulePrefixInfo,
    depthOffset: number,
): SectorBucket[] {
    const byKey = new Map<string, SectorBucket>();
    for (const item of nonTestItems) {
        const key = extractModuleSegment(item.unit, prefixInfo, depthOffset);
        let bucket = byKey.get(key);
        if (!bucket) {
            bucket = {
                key,
                label: key,
                color: SECTOR_ACCENT_COLORS[byKey.size % SECTOR_ACCENT_COLORS.length],
                domain: [],
                application: [],
                ports: [],
                adapters: [],
                totalCount: 0,
                startAngle: 0,
                endAngle: 0,
            };
            byKey.set(key, bucket);
        }
        assignRoleToSector(bucket, item);
    }

    let sorted = Array.from(byKey.values()).sort(
        (a, b) => b.totalCount - a.totalCount || a.label.localeCompare(b.label),
    );

    if (sorted.length < 2) {
        return sorted;
    }

    // Group long tail modules into an "Other" sector when there are too many sectors
    if (sorted.length > MAX_RADIAL_SECTORS) {
        const kept = sorted.slice(0, MAX_RADIAL_SECTORS - 1);
        const tail = sorted.slice(MAX_RADIAL_SECTORS - 1);
        const otherBucket: SectorBucket = {
            key: "__other__",
            label: `Other (${tail.length} modules)`,
            color: SECTOR_ACCENT_COLORS[(MAX_RADIAL_SECTORS - 1) % SECTOR_ACCENT_COLORS.length],
            domain: tail.flatMap((s) => s.domain),
            application: tail.flatMap((s) => s.application),
            ports: tail.flatMap((s) => s.ports),
            adapters: tail.flatMap((s) => s.adapters),
            totalCount: tail.reduce((sum, s) => sum + s.totalCount, 0),
            startAngle: 0,
            endAngle: 0,
        };
        sorted = [...kept, otherBucket];
    }

    // Weight angular span by peak inner-ring demand so domain-heavy modules don't inflate r0Outer
    const weights = sorted.map((s) =>
        Math.max(
            1,
            s.domain.length * 2.5,
            s.application.length * 1.5,
            s.ports.length,
            s.adapters.length,
            s.totalCount * 0.4,
        ),
    );
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    const minAngle = Math.min((2 * Math.PI) / (sorted.length * 2.2), 0.35);
    const remainingAngle = Math.max(0, 2 * Math.PI - minAngle * sorted.length);

    let cursorAngle = Math.PI / 2;
    sorted.forEach((sector, idx) => {
        sector.color = SECTOR_ACCENT_COLORS[idx % SECTOR_ACCENT_COLORS.length];
        const share = totalWeight > 0 ? weights[idx] / totalWeight : 1 / sorted.length;
        const span = minAngle + remainingAngle * share;
        sector.startAngle = cursorAngle;
        sector.endAngle = cursorAngle + span;
        cursorAngle += span;
    });

    return sorted;
}

export function computeConcentricLayout(
    projectData: ProjectAnalysisDTO,
    options?: LayoutOptions,
): SceneLayoutResult {
    const testUnitSet = new Set(projectData.testClasses || []);
    const allUnits = getAllUnits(projectData);

    const allNonTestUnits = allUnits.filter((u) => !isTestUnit(u, testUnitSet));
    const prefixInfo = findEffectiveModulePrefix(allNonTestUnits);

    // Compute available top-level modules for the module filter dropdown
    const moduleCounts = new Map<string, number>();
    for (const unit of allNonTestUnits) {
        const mod = extractModuleSegment(unit, prefixInfo, 0);
        moduleCounts.set(mod, (moduleCounts.get(mod) ?? 0) + 1);
    }
    const availableModules: ModuleOption[] = Array.from(moduleCounts.entries())
        .map(([key, count]) => ({ key, label: key, count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    const activeModuleFilter =
        options?.moduleFilter && moduleCounts.has(options.moduleFilter)
            ? options.moduleFilter
            : null;

    const scopedUnits = activeModuleFilter
        ? allUnits.filter(
              (u) => extractModuleSegment(u, prefixInfo, 0) === activeModuleFilter,
          )
        : allUnits;

    const nonTestItems: RoleItem[] = [];
    const testUnits: ProcessedClassInstance[] = [];

    for (const unit of scopedUnits) {
        const role = inferHexagonalRole(unit, isTestUnit(unit, testUnitSet));
        if (role === "TESTING") {
            testUnits.push(unit);
        } else {
            nonTestItems.push({ unit, role: role === "UNKNOWN" ? "DOMAIN" : role });
        }
    }

    // When viewing all modules -> slice by top-level module (depthOffset = 0).
    // When focused on a single module -> slice by its submodules ONLY if they are real submodules
    // (not architectural layer folders like domain/application/port/adapter).
    const sectorDepthOffset = activeModuleFilter ? 1 : 0;
    const rawSectorBuckets = buildSectorBuckets(nonTestItems, prefixInfo, sectorDepthOffset);
    const subpackagesAreLayers =
        activeModuleFilter !== null &&
        rawSectorBuckets.length > 0 &&
        rawSectorBuckets.filter((b) => LAYER_SUBPACKAGE_NAMES.has(b.key.toLowerCase())).length /
            rawSectorBuckets.length >=
            0.5;
    const sectorBuckets = subpackagesAreLayers ? [] : rawSectorBuckets;
    const useRadialSectors = sectorBuckets.length >= 2;

    const cubes: CompUnitVisual[] = [];
    const classPosMap: Record<string, [number, number, number]> = {};
    const ringByCubeId: Record<string, CubeRingInfo> = {};
    const rows: CompUnitVisual[][] = [];
    const rawNameCounts = new Map<string, number>();
    const usedIds = new Set<string>();

    let r0Outer: number;
    let r1Inner: number;
    let r1Outer: number;
    let r2Inner: number;
    let r2Outer: number;
    let r3Inner: number;
    let r3Outer: number;

    const domainCount = nonTestItems.filter((i) => i.role === "DOMAIN").length;
    const appCount = nonTestItems.filter((i) => i.role === "APPLICATION").length;
    const inboundPortCount = nonTestItems.filter((i) => i.role === "INBOUND_PORT").length;
    const outboundPortCount = nonTestItems.filter((i) => i.role === "OUTBOUND_PORT").length;
    const genericPortCount = nonTestItems.filter((i) => i.role === "PORT").length;
    const drivingCount = nonTestItems.filter((i) => i.role === "DRIVING_ADAPTER").length;
    const drivenCount = nonTestItems.filter((i) => i.role === "DRIVEN_ADAPTER").length;
    const totalPorts = inboundPortCount + outboundPortCount + genericPortCount;
    const totalAdapters = drivingCount + drivenCount;

    const sectors: RadialSectorSpec[] = [];

    if (useRadialSectors) {
        const ring0Cubes: CompUnitVisual[] = [];
        const ring1Cubes: CompUnitVisual[] = [];
        const ring2Cubes: CompUnitVisual[] = [];
        const ring3Cubes: CompUnitVisual[] = [];

        const padAngle = (start: number, end: number) => {
            const span = end - start;
            const pad = Math.min(0.06, span * 0.12);
            return [start + pad, end - pad] as const;
        };

        // Ring 0: compute r0Start dynamically so the narrowest active sector never overlaps neighbors
        const activeDomainSectors = sectorBuckets.filter((s) => s.domain.length > 0);
        const minDomainSpan =
            activeDomainSectors.length > 0
                ? Math.min(...activeDomainSectors.map((s) => s.endAngle - s.startAngle))
                : Math.PI;
        const minChordRadius =
            minDomainSpan > 0.05
                ? TRACK_ARC_STEP / (2 * Math.sin(Math.min(Math.PI / 2, minDomainSpan / 2)))
                : TRACK_RADIAL_STEP;
        const r0Start = Math.max(TRACK_RADIAL_STEP * 0.95, minChordRadius);
        let r0Max = r0Start;
        for (const sector of sectorBuckets) {
            if (sector.domain.length === 0) continue;
            const [a0, a1] = padAngle(sector.startAngle, sector.endAngle);
            const last = placeInAnnularBand(
                sector.domain,
                r0Start,
                3,
                a0,
                a1,
                `${sector.key}-domain`,
                0,
                0,
                usedIds,
                rawNameCounts,
                cubes,
                ring0Cubes,
                classPosMap,
                ringByCubeId,
            );
            r0Max = Math.max(r0Max, last);
        }
        rows.push(ring0Cubes);
        r0Outer = domainCount > 0 ? Math.max(4.0, r0Max + MAX_SIZE) : 3.0;

        // Ring 1: Application
        r1Inner = r0Outer + (appCount > 0 ? BAND_RADIAL_GAP : EMPTY_BAND_GAP);
        const r1Start = r1Inner + MAX_SIZE * 0.75;
        let r1Max = r1Start;
        for (const sector of sectorBuckets) {
            if (sector.application.length === 0) continue;
            const [a0, a1] = padAngle(sector.startAngle, sector.endAngle);
            const last = placeInAnnularBand(
                sector.application,
                r1Start,
                1,
                a0,
                a1,
                `${sector.key}-application`,
                1,
                1,
                usedIds,
                rawNameCounts,
                cubes,
                ring1Cubes,
                classPosMap,
                ringByCubeId,
            );
            r1Max = Math.max(r1Max, last);
        }
        rows.push(ring1Cubes);
        r1Outer = appCount > 0 ? r1Max + MAX_SIZE : r1Inner + EMPTY_BAND_THICKNESS;

        // Ring 2: Ports
        r2Inner = r1Outer + (totalPorts > 0 ? BAND_RADIAL_GAP : EMPTY_BAND_GAP);
        const r2Start = r2Inner + MAX_SIZE * 0.75;
        let r2Max = r2Start;
        for (const sector of sectorBuckets) {
            if (sector.ports.length === 0) continue;
            const [a0, a1] = padAngle(sector.startAngle, sector.endAngle);
            const last = placeInAnnularBand(
                sector.ports,
                r2Start,
                -1,
                a0,
                a1,
                `${sector.key}-ports`,
                2,
                2,
                usedIds,
                rawNameCounts,
                cubes,
                ring2Cubes,
                classPosMap,
                ringByCubeId,
            );
            r2Max = Math.max(r2Max, last);
        }
        rows.push(ring2Cubes);
        r2Outer = totalPorts > 0 ? r2Max + MAX_SIZE : r2Inner + EMPTY_BAND_THICKNESS;

        // Ring 3: Adapters
        r3Inner = r2Outer + (totalAdapters > 0 ? BAND_RADIAL_GAP : EMPTY_BAND_GAP);
        const r3Start = r3Inner + MAX_SIZE * 0.75;
        let r3Max = r3Start;
        for (const sector of sectorBuckets) {
            if (sector.adapters.length === 0) continue;
            const [a0, a1] = padAngle(sector.startAngle, sector.endAngle);
            const last = placeInAnnularBand(
                sector.adapters,
                r3Start,
                -3,
                a0,
                a1,
                `${sector.key}-adapters`,
                3,
                3,
                usedIds,
                rawNameCounts,
                cubes,
                ring3Cubes,
                classPosMap,
                ringByCubeId,
            );
            r3Max = Math.max(r3Max, last);
        }
        rows.push(ring3Cubes);
        r3Outer = totalAdapters > 0 ? r3Max + MAX_SIZE : r3Inner + EMPTY_BAND_THICKNESS;

        for (const sector of sectorBuckets) {
            sectors.push({
                id: `sector-${sector.key}`,
                label: sector.label,
                startAngle: sector.startAngle,
                endAngle: sector.endAngle,
                outerRadius: r3Outer,
                color: sector.color,
                classCount: sector.totalCount,
            });
        }
    } else {
        // Single-module (or flat project) concentric layout with top/bottom Driving/Driven split
        const domainItems = nonTestItems.filter((i) => i.role === "DOMAIN");
        const applicationItems = nonTestItems.filter((i) => i.role === "APPLICATION");
        const inboundPortItems = nonTestItems.filter((i) => i.role === "INBOUND_PORT");
        const outboundPortItems = nonTestItems.filter((i) => i.role === "OUTBOUND_PORT");
        const genericPortItems = nonTestItems.filter((i) => i.role === "PORT");
        const drivingItems = nonTestItems.filter((i) => i.role === "DRIVING_ADAPTER");
        const drivenItems = nonTestItems.filter((i) => i.role === "DRIVEN_ADAPTER");

        const ring0Cubes: CompUnitVisual[] = [];
        const r0Last = placeInAnnularBand(
            domainItems,
            0,
            3,
            Math.PI / 2,
            Math.PI / 2 + 2 * Math.PI,
            "domain",
            0,
            0,
            usedIds,
            rawNameCounts,
            cubes,
            ring0Cubes,
            classPosMap,
            ringByCubeId,
        );
        rows.push(ring0Cubes);
        r0Outer = domainItems.length > 0 ? Math.max(3.5, r0Last + MAX_SIZE) : 2.4;

        r1Inner = r0Outer + (applicationItems.length > 0 ? BAND_RADIAL_GAP : EMPTY_BAND_GAP);
        const ring1Cubes: CompUnitVisual[] = [];
        const r1Last = placeInAnnularBand(
            applicationItems,
            r1Inner + MAX_SIZE * 0.75,
            1,
            Math.PI / 2,
            Math.PI / 2 + 2 * Math.PI,
            "application",
            1,
            1,
            usedIds,
            rawNameCounts,
            cubes,
            ring1Cubes,
            classPosMap,
            ringByCubeId,
        );
        rows.push(ring1Cubes);
        r1Outer =
            applicationItems.length > 0 ? r1Last + MAX_SIZE : r1Inner + EMPTY_BAND_THICKNESS;

        r2Inner = r1Outer + (totalPorts > 0 ? BAND_RADIAL_GAP : EMPTY_BAND_GAP);
        const r2Start = r2Inner + MAX_SIZE * 0.75;
        const ring2Cubes: CompUnitVisual[] = [];
        let r2Last = r2Start;
        const topPorts = inboundPortItems;
        const bottomPorts = [...outboundPortItems, ...genericPortItems];

        if (topPorts.length > 0 && bottomPorts.length > 0) {
            const topOuter = placeInAnnularBand(
                topPorts,
                r2Start,
                -1,
                Math.PI * 0.08,
                Math.PI * 0.92,
                "inbound-ports",
                2,
                2,
                usedIds,
                rawNameCounts,
                cubes,
                ring2Cubes,
                classPosMap,
                ringByCubeId,
            );
            const bottomOuter = placeInAnnularBand(
                bottomPorts,
                r2Start,
                -1,
                Math.PI * 1.08,
                Math.PI * 1.92,
                "outbound-ports",
                2,
                2,
                usedIds,
                rawNameCounts,
                cubes,
                ring2Cubes,
                classPosMap,
                ringByCubeId,
            );
            r2Last = Math.max(topOuter, bottomOuter);
        } else {
            const singlePortGroup = topPorts.length > 0 ? topPorts : bottomPorts;
            r2Last = placeInAnnularBand(
                singlePortGroup,
                r2Start,
                -1,
                Math.PI / 2,
                Math.PI / 2 + 2 * Math.PI,
                "ports",
                2,
                2,
                usedIds,
                rawNameCounts,
                cubes,
                ring2Cubes,
                classPosMap,
                ringByCubeId,
            );
        }
        rows.push(ring2Cubes);
        r2Outer = totalPorts > 0 ? r2Last + MAX_SIZE : r2Inner + EMPTY_BAND_THICKNESS;

        r3Inner = r2Outer + (totalAdapters > 0 ? BAND_RADIAL_GAP : EMPTY_BAND_GAP);
        const r3Start = r3Inner + MAX_SIZE * 0.75;
        const ring3Cubes: CompUnitVisual[] = [];
        let r3Last = r3Start;
        if (drivingItems.length > 0 && drivenItems.length > 0) {
            const drivingOuter = placeInAnnularBand(
                drivingItems,
                r3Start,
                -3,
                Math.PI * 0.08,
                Math.PI * 0.92,
                "driving",
                3,
                3,
                usedIds,
                rawNameCounts,
                cubes,
                ring3Cubes,
                classPosMap,
                ringByCubeId,
            );
            const drivenOuter = placeInAnnularBand(
                drivenItems,
                r3Start,
                -3,
                Math.PI * 1.08,
                Math.PI * 1.92,
                "driven",
                3,
                3,
                usedIds,
                rawNameCounts,
                cubes,
                ring3Cubes,
                classPosMap,
                ringByCubeId,
            );
            r3Last = Math.max(drivingOuter, drivenOuter);
        } else {
            const singleAdapterGroup = drivingItems.length > 0 ? drivingItems : drivenItems;
            r3Last = placeInAnnularBand(
                singleAdapterGroup,
                r3Start,
                -3,
                Math.PI / 2,
                Math.PI / 2 + 2 * Math.PI,
                "adapters",
                3,
                3,
                usedIds,
                rawNameCounts,
                cubes,
                ring3Cubes,
                classPosMap,
                ringByCubeId,
            );
        }
        rows.push(ring3Cubes);
        r3Outer = totalAdapters > 0 ? r3Last + MAX_SIZE : r3Inner + EMPTY_BAND_THICKNESS;
    }

    const portsBreakdown =
        inboundPortCount > 0 || outboundPortCount > 0
            ? `${inboundPortCount} in / ${outboundPortCount + genericPortCount} out`
            : `${totalPorts}`;

    const rings: ConcentricRingSpec[] = [
        {
            ringIndex: 0,
            innerRadius: 0,
            outerRadius: r0Outer,
            z: 3,
            color: RING_COLORS[0],
            label: `Ring 1 — Core / Domain (${domainCount})`,
        },
        {
            ringIndex: 1,
            innerRadius: r1Inner,
            outerRadius: r1Outer,
            z: 1,
            color: RING_COLORS[1],
            label: `Ring 2 — Application (${appCount})`,
        },
        {
            ringIndex: 2,
            innerRadius: r2Inner,
            outerRadius: r2Outer,
            z: -1,
            color: RING_COLORS[2],
            label: `Ring 3 — Ports (${portsBreakdown})`,
        },
        {
            ringIndex: 3,
            innerRadius: r3Inner,
            outerRadius: r3Outer,
            z: -3,
            color: RING_COLORS[3],
            label: `Ring 4 — Adapters (${drivingCount} driving / ${drivenCount} driven)`,
        },
    ];

    const maxLabelExtent =
        sectors.length > 0 ? Math.max(8, Math.min(34, r3Outer * 0.3)) : 0;

    const boxes: LayoutBox[] = [];
    if (testUnits.length > 0) {
        layoutWrappedGroup(
            testUnits,
            "testClasses",
            `Test Classes (${testUnits.length})`,
            -(r3Outer + maxLabelExtent + 4),
            -3,
            4,
            usedIds,
            rawNameCounts,
            cubes,
            classPosMap,
            boxes,
            rows,
        );
    }

    disambiguateDisplayNames(cubes, rawNameCounts);

    const bounds = computeSceneBounds(cubes, rings, boxes);
    if (sectors.length > 0) {
        bounds.width += maxLabelExtent * 2;
        bounds.height += maxLabelExtent * 2;
    }

    return {
        cubes,
        classPosMap,
        boxes,
        rings,
        platforms: [],
        sectors,
        availableModules: availableModules.length >= 2 ? availableModules : [],
        ringByCubeId,
        rows,
        bounds,
        cameraPreset: "front",
    };
}
