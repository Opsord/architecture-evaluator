import type { GitMetadataDTO } from "../../../../../types/GitMetadata.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { HexagonalRole, RoleSource } from "../../../../../types/analysis/ArchitecturalSignals.ts";
import { LayerAnnotation } from "../../../../../types/class/LayerAnnotation.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";
import type {
    CubeLayerInfo,
    CubeRingInfo,
    DependencyEdge,
    SceneLayoutMode,
} from "./types.ts";
import { matchesImportGroups } from "./externalDependencyRules.ts";
import type { ExternalImportGroup, ExternalRuleLanguage } from "./externalDependencyRules.ts";
import {
    getAllUnits,
    inferHexagonalRole,
    isHexagonalViolation,
    isLayerViolation,
    isTestUnit,
} from "./shared.ts";

export type ViolationArchitecture = "hexagonal" | "layers";

export type ViolationRuleId =
    | "HEX_DOMAIN_TO_ADAPTER"
    | "HEX_DOMAIN_TO_APPLICATION"
    | "HEX_DOMAIN_TO_INBOUND_PORT"
    | "HEX_APPLICATION_TO_ADAPTER"
    | "HEX_PORT_TO_ADAPTER"
    | "HEX_DOMAIN_USES_FRAMEWORK"
    | "HEX_APPLICATION_USES_SDK"
    | "HEX_APPLICATION_USES_WEB_OR_PERSISTENCE"
    | "HEX_PORT_EXPOSES_FRAMEWORK"
    | "LAYER_REVERSE_DEPENDENCY";

export type ViolationSeverity = "HIGH" | "MEDIUM" | "LOW";

export type ViolationKind =
    | "PERSISTENCE_LEAK"
    | "CONFIG_LEAK"
    | "MISPLACED_TYPE"
    | "ADAPTER_DEPENDENCY"
    | "INWARD_RULE"
    | "EXTERNAL_DEPENDENCY"
    | "LAYER_ORDER";

export interface ViolationEndpoint {
    id: string;
    name: string;
    qualifiedName: string;
    packageName: string;
    zone: string;
    role: string;
}

export interface ViolationOffender extends ViolationEndpoint {
    roleSource?: RoleSource;
    roleEvidence?: string;
}

export interface ViolationEvidence {
    filePath?: string;
    imports: string[];
    /** Imports are per file, so they do not prove which of its types uses them. */
    sharedFile: boolean;
}

export interface ViolationDependency {
    edgeKey: string;
    ruleId: ViolationRuleId;
    ruleTitle: string;
    remediationHint: string;
    severity: ViolationSeverity;
    kind: ViolationKind;
    evidence: ViolationEvidence;
    dependsOn: ViolationEndpoint;
}

export interface ViolationGroup {
    offender: ViolationOffender;
    violations: ViolationDependency[];
}

export interface ViolationRuleSummary {
    ruleId: ViolationRuleId;
    title: string;
    count: number;
}

export interface ViolationTargetSummary {
    qualifiedName: string;
    count: number;
}

export interface ViolationCoverage {
    totalClasses: number;
    byRole: Partial<Record<HexagonalRole, number>>;
    unclassified: number;
    domainByPurityOnly: number;
}

export interface ViolationReport {
    schemaVersion: 2;
    generatedAt: string;
    projectName: string;
    language?: string;
    rootPath?: string;
    git?: {
        branch?: string;
        commitHash?: string;
        repositoryUrl?: string;
    };
    architecture: ViolationArchitecture;
    moduleScope: string | null;
    totalViolations: number;
    edgeViolationCount: number;
    externalViolationCount: number;
    offenderCount: number;
    summaryByRule: ViolationRuleSummary[];
    summaryBySeverity: Record<ViolationSeverity, number>;
    topTargets: ViolationTargetSummary[];
    coverage?: ViolationCoverage;
    legacyRoles: boolean;
    groups: ViolationGroup[];
}

interface RuleClassification {
    ruleId: ViolationRuleId;
    ruleTitle: string;
    remediationHint: string;
}

interface KindClassification {
    kind: ViolationKind;
    severity: ViolationSeverity;
    /** Replaces the rule hint when the target calls for more specific advice. */
    remediationHint?: string;
}

interface ExternalRule extends RuleClassification {
    roles: readonly HexagonalRole[];
    groups: readonly ExternalImportGroup[];
    severity: ViolationSeverity;
}

const MAX_TOP_TARGETS = 10;

const SEVERITY_RANK: Record<ViolationSeverity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

const PERSISTENCE_ANNOTATIONS = new Set([
    "Entity", "Document", "Repository", "Embeddable", "MappedSuperclass",
]);
const CONFIG_ANNOTATIONS = new Set(["Configuration", "ConfigurationProperties"]);

const EXTERNAL_RULES: readonly ExternalRule[] = [
    {
        ruleId: "HEX_DOMAIN_USES_FRAMEWORK",
        ruleTitle: "Domain uses a framework or SDK",
        remediationHint:
            "Keep Domain free of frameworks: register the class as a bean from configuration, or move the technical code to an adapter behind an outbound port.",
        roles: ["DOMAIN"],
        groups: ["FRAMEWORK", "WEB", "PERSISTENCE", "SDK"],
        severity: "HIGH",
    },
    {
        ruleId: "HEX_APPLICATION_USES_SDK",
        ruleTitle: "Application uses an external SDK",
        remediationHint: "Hide the SDK behind an outbound port and call it only from an adapter.",
        roles: ["APPLICATION"],
        groups: ["SDK"],
        severity: "HIGH",
    },
    {
        ruleId: "HEX_APPLICATION_USES_WEB_OR_PERSISTENCE",
        ruleTitle: "Application uses web or persistence types",
        remediationHint:
            "Pass plain values or application DTOs into the use case and handle web or persistence types in adapters.",
        roles: ["APPLICATION"],
        groups: ["WEB", "PERSISTENCE"],
        severity: "MEDIUM",
    },
    {
        ruleId: "HEX_PORT_EXPOSES_FRAMEWORK",
        ruleTitle: "Port exposes framework types",
        remediationHint: "Use domain types or port-level DTOs in the port signature.",
        roles: ["PORT", "INBOUND_PORT", "OUTBOUND_PORT"],
        groups: ["WEB", "PERSISTENCE", "SDK"],
        severity: "HIGH",
    },
];

function classifyHexagonalViolation(
    sourceRing: CubeRingInfo | undefined,
    targetRing: CubeRingInfo | undefined,
): RuleClassification | null {
    if (!isHexagonalViolation(sourceRing, targetRing) || !sourceRing || !targetRing) {
        return null;
    }

    if (targetRing.ringIndex === 0) {
        if (sourceRing.ringIndex === 3) {
            return {
                ruleId: "HEX_DOMAIN_TO_ADAPTER",
                ruleTitle: "Domain depends on Adapter",
                remediationHint:
                    "Define an outbound port interface in Domain/Ports and invert the dependency via constructor injection (DIP).",
            };
        }
        if (sourceRing.ringIndex === 1) {
            return {
                ruleId: "HEX_DOMAIN_TO_APPLICATION",
                ruleTitle: "Domain depends on Application",
                remediationHint:
                    "Keep Domain pure: move orchestration to Application or pass required data/domain interfaces into Domain.",
            };
        }
        if (sourceRing.ringIndex === 2 && sourceRing.role === "INBOUND_PORT") {
            return {
                ruleId: "HEX_DOMAIN_TO_INBOUND_PORT",
                ruleTitle: "Domain depends on Inbound Port",
                remediationHint:
                    "Decouple Domain from inbound use-case contracts; depend only on Domain types or outbound ports.",
            };
        }
    }

    if (targetRing.ringIndex === 1 && sourceRing.ringIndex === 3) {
        return {
            ruleId: "HEX_APPLICATION_TO_ADAPTER",
            ruleTitle: "Application depends on Adapter",
            remediationHint:
                "Introduce or reuse an outbound port interface and let the adapter implement it instead of importing the adapter directly.",
        };
    }

    if (targetRing.ringIndex === 2 && sourceRing.ringIndex === 3) {
        return {
            ruleId: "HEX_PORT_TO_ADAPTER",
            ruleTitle: "Port depends on Adapter",
            remediationHint:
                "Replace adapter types in the port signature with Domain models or port-level DTOs.",
        };
    }

    return {
        ruleId: "HEX_DOMAIN_TO_ADAPTER",
        ruleTitle: `${targetRing.ringLabel} depends on ${sourceRing.ringLabel}`,
        remediationHint:
            "Invert the dependency so inner rings only depend on inner types or port interfaces.",
    };
}

function classifyLayerViolation(
    sourceLayer: CubeLayerInfo | undefined,
    targetLayer: CubeLayerInfo | undefined,
): RuleClassification | null {
    if (!isLayerViolation(sourceLayer, targetLayer) || !sourceLayer || !targetLayer) {
        return null;
    }

    return {
        ruleId: "LAYER_REVERSE_DEPENDENCY",
        ruleTitle: `${targetLayer.tierLabel} depends on ${sourceLayer.tierLabel}`,
        remediationHint:
            "Reverse-layer dependency: move coordination up to the higher tier, pass data via DTOs/parameters, or decouple with an interface/event.",
    };
}

/** Unique imports of the file that declares the unit, in alphabetical order. */
function collectImports(unit: ProcessedClassInstance | undefined): string[] {
    const classified = unit?.classAnalysisInstance?.classifiedDependencies;
    if (!classified) {
        return [];
    }
    return [...new Set(Object.values(classified).flat())].sort((a, b) => a.localeCompare(b));
}

function hasAnnotation(unit: ProcessedClassInstance, simpleNames: Set<string>): boolean {
    return (unit.classInstance?.annotations ?? []).some((annotation) =>
        simpleNames.has(annotation.slice(annotation.lastIndexOf(".") + 1)),
    );
}

function isAdapterRole(role: HexagonalRole | undefined): boolean {
    return role === "DRIVING_ADAPTER" || role === "DRIVEN_ADAPTER";
}

function buildProjectRoleMap(projectData: ProjectAnalysisDTO): Map<string, HexagonalRole> {
    const testUnitSet = new Set(projectData.testClasses || []);
    const roleByName = new Map<string, HexagonalRole>();
    for (const unit of getAllUnits(projectData)) {
        const qualifiedName = unit.classInstance?.qualifiedName?.trim();
        if (qualifiedName) {
            roleByName.set(qualifiedName, inferHexagonalRole(unit, isTestUnit(unit, testUnitSet)));
        }
    }
    return roleByName;
}

function resolveRuleLanguage(language: string | undefined): ExternalRuleLanguage | null {
    if (!language || language === "JAVA") {
        return "JAVA";
    }
    if (language === "TYPESCRIPT" || language === "JAVASCRIPT") {
        return "NODE";
    }
    return null;
}

/**
 * `domainPure` alone is not enough: an HTTP or payment client without annotations is also "pure",
 * and that one does need a port.
 */
function isMisplacedType(
    unit: ProcessedClassInstance,
    ruleLanguage: ExternalRuleLanguage | null,
    roleByName: Map<string, HexagonalRole>,
): boolean {
    if (!ruleLanguage) {
        return false;
    }
    const ci = unit.classInstance;
    return (
        unit.classAnalysisInstance?.architecturalSignals?.domainPure === true &&
        (ci?.superClasses ?? []).length === 0 &&
        (ci?.implementedInterfaces ?? []).length === 0 &&
        !collectImports(unit).some((name) =>
            matchesImportGroups(name, ["WEB", "PERSISTENCE", "SDK", "NETWORK_IO"], ruleLanguage),
        ) &&
        !(ci?.classDependencies ?? []).some((dep) => isAdapterRole(roleByName.get(dep)))
    );
}

function classifyAdapterTarget(
    unit: ProcessedClassInstance | undefined,
    ruleLanguage: ExternalRuleLanguage | null,
    roleByName: Map<string, HexagonalRole>,
): KindClassification {
    if (unit) {
        const layer = unit.classInstance?.layerAnnotation;
        if (
            hasAnnotation(unit, PERSISTENCE_ANNOTATIONS) ||
            layer === LayerAnnotation.ENTITY ||
            layer === LayerAnnotation.DOCUMENT ||
            layer === LayerAnnotation.REPOSITORY
        ) {
            return {
                kind: "PERSISTENCE_LEAK",
                severity: "HIGH",
                remediationHint:
                    "Depend on an outbound port that exposes domain types, and keep persistence types inside the adapter.",
            };
        }
        if (hasAnnotation(unit, CONFIG_ANNOTATIONS)) {
            return {
                kind: "CONFIG_LEAK",
                severity: "MEDIUM",
                remediationHint:
                    "Inject a small typed object with only the values this class needs instead of the configuration class.",
            };
        }
        if (isMisplacedType(unit, ruleLanguage, roleByName)) {
            return {
                kind: "MISPLACED_TYPE",
                severity: "LOW",
                remediationHint:
                    "This class is probably misplaced: it has no framework, SDK or adapter dependencies. Confirm it holds no infrastructure details, then move it to Domain, Application or a shared module. Do not create a port for it.",
            };
        }
    }
    return { kind: "ADAPTER_DEPENDENCY", severity: "HIGH" };
}

function buildEvidence(unit: ProcessedClassInstance | undefined, imports: string[]): ViolationEvidence {
    const analysis = unit?.classAnalysisInstance;
    return {
        ...(unit?.filePath ? { filePath: unit.filePath } : {}),
        imports,
        sharedFile: (analysis?.classCount ?? 0) + (analysis?.interfaceCount ?? 0) > 1,
    };
}

/** Matches exact and static imports of the target, and wildcard imports of its package. */
function findImportsOf(target: ViolationEndpoint, imports: string[]): string[] {
    return imports.filter(
        (name) =>
            name === target.qualifiedName ||
            name.startsWith(`${target.qualifiedName}.`) ||
            (target.packageName !== "" && name === `${target.packageName}.*`),
    );
}

/** Synthetic endpoint for a type or package that is not part of the project. */
function buildExternalEndpoint(
    importName: string,
    ruleLanguage: ExternalRuleLanguage = "JAVA",
): ViolationEndpoint {
    if (ruleLanguage === "NODE") {
        const isScoped = importName.startsWith("@");
        const parts = importName.split("/");
        const packageName = isScoped && parts.length >= 2 ? `${parts[0]}/${parts[1]}` : parts[0];
        const name = isScoped && parts.length === 2 ? importName : parts[parts.length - 1];
        return {
            id: `external:${importName}`,
            name,
            qualifiedName: importName,
            packageName,
            zone: "External",
            role: "EXTERNAL",
        };
    }
    const segments = importName.split(".");
    // Static imports include the member after the type: a.b.Type.MEMBER
    const typeIndex = segments.findIndex((segment) => /^[A-Z]/.test(segment));
    const nameIndex = typeIndex >= 0 ? typeIndex : segments.length - 1;
    const isWildcard = segments[nameIndex] === "*";
    return {
        id: `external:${importName}`,
        name: isWildcard ? segments.slice(-2).join(".") : segments[nameIndex],
        qualifiedName: importName,
        packageName: segments.slice(0, nameIndex).join("."),
        zone: "External",
        role: "EXTERNAL",
    };
}

function buildEndpoint(
    cubeId: string,
    fallbackLabel: string,
    cubeById: Map<string, CompUnitVisual>,
    zone: string,
    role: string,
): ViolationEndpoint {
    const cube = cubeById.get(cubeId);
    const ci = cube?.data.classInstance;
    const name = ci?.name?.trim() || cube?.displayName || fallbackLabel;
    const packageName =
        ci?.packageName && ci.packageName !== "default" ? ci.packageName.trim() : "";
    const qualifiedName =
        ci?.qualifiedName?.trim() ||
        (packageName ? `${packageName}.${name}` : name);

    return {
        id: cubeId,
        name,
        qualifiedName,
        packageName,
        zone,
        role,
    };
}

export interface BuildViolationReportParams {
    projectData: ProjectAnalysisDTO;
    projectNameOverride?: string;
    fallbackGitMetadata?: GitMetadataDTO;
    layoutMode: SceneLayoutMode;
    moduleScope: string | null;
    cubes: CompUnitVisual[];
    allEdges: DependencyEdge[];
    ringByCubeId: Record<string, CubeRingInfo>;
    layerByCubeId: Record<string, CubeLayerInfo>;
    generatedAt?: string;
}

export function buildViolationReport({
    projectData,
    projectNameOverride,
    fallbackGitMetadata,
    layoutMode,
    moduleScope,
    cubes,
    allEdges,
    ringByCubeId,
    layerByCubeId,
    generatedAt = new Date().toISOString(),
}: BuildViolationReportParams): ViolationReport | null {
    if (layoutMode !== "concentric" && layoutMode !== "layers") {
        return null;
    }

    const architecture: ViolationArchitecture =
        layoutMode === "concentric" ? "hexagonal" : "layers";

    const cubeById = new Map<string, CompUnitVisual>();
    for (const cube of cubes) {
        cubeById.set(cube.id, cube);
    }

    const isHexagonal = architecture === "hexagonal";
    const ruleLanguage = resolveRuleLanguage(projectData.language);
    // Covers the whole project so the module filter does not change how a target is classified.
    const roleByName = isHexagonal
        ? buildProjectRoleMap(projectData)
        : new Map<string, HexagonalRole>();

    // Memoized per class: hotspots appear in many edges.
    const importsByCubeId = new Map<string, string[]>();
    const importsOf = (cubeId: string): string[] => {
        let imports = importsByCubeId.get(cubeId);
        if (!imports) {
            imports = collectImports(cubeById.get(cubeId)?.data);
            importsByCubeId.set(cubeId, imports);
        }
        return imports;
    };
    const adapterKindByCubeId = new Map<string, KindClassification>();
    const adapterKindOf = (cubeId: string): KindClassification => {
        let kind = adapterKindByCubeId.get(cubeId);
        if (!kind) {
            kind = classifyAdapterTarget(cubeById.get(cubeId)?.data, ruleLanguage, roleByName);
            adapterKindByCubeId.set(cubeId, kind);
        }
        return kind;
    };

    const groupMap = new Map<string, ViolationGroup>();
    const ruleSummaryMap = new Map<ViolationRuleId, ViolationRuleSummary>();
    const summaryBySeverity: Record<ViolationSeverity, number> = { HIGH: 0, MEDIUM: 0, LOW: 0 };
    const targetSummaryMap = new Map<string, ViolationTargetSummary>();
    let edgeViolationCount = 0;
    let externalViolationCount = 0;

    const addViolation = (
        offenderId: string,
        offenderLabel: string,
        offenderZone: string,
        offenderRole: string,
        violation: ViolationDependency,
    ) => {
        summaryBySeverity[violation.severity] += 1;

        const existingSummary = ruleSummaryMap.get(violation.ruleId);
        if (existingSummary) {
            existingSummary.count += 1;
        } else {
            ruleSummaryMap.set(violation.ruleId, {
                ruleId: violation.ruleId,
                title: isHexagonal ? violation.ruleTitle : "Reverse-layer dependency",
                count: 1,
            });
        }

        let group = groupMap.get(offenderId);
        if (!group) {
            const signals = isHexagonal
                ? cubeById.get(offenderId)?.data.classAnalysisInstance?.architecturalSignals
                : undefined;
            group = {
                offender: {
                    ...buildEndpoint(offenderId, offenderLabel, cubeById, offenderZone, offenderRole),
                    ...(signals?.roleSource ? { roleSource: signals.roleSource } : {}),
                    ...(signals?.roleEvidence ? { roleEvidence: signals.roleEvidence } : {}),
                },
                violations: [],
            };
            groupMap.set(offenderId, group);
        }
        group.violations.push(violation);
    };

    for (const edge of allEdges) {
        let classification: RuleClassification | null = null;
        let kind: KindClassification;
        let offenderZone = "Unknown";
        let offenderRole = "UNKNOWN";
        let depZone = "Unknown";
        let depRole = "UNKNOWN";

        if (isHexagonal) {
            const sourceRing = ringByCubeId[edge.source];
            const targetRing = ringByCubeId[edge.target];
            classification = classifyHexagonalViolation(sourceRing, targetRing);
            if (!classification || !sourceRing || !targetRing) {
                continue;
            }
            offenderZone = targetRing.ringLabel;
            offenderRole = targetRing.role;
            depZone = sourceRing.ringLabel;
            depRole = sourceRing.role;
            kind =
                sourceRing.ringIndex === 3
                    ? adapterKindOf(edge.source)
                    : { kind: "INWARD_RULE", severity: "HIGH" };
        } else {
            const sourceLayer = layerByCubeId[edge.source];
            const targetLayer = layerByCubeId[edge.target];
            classification = classifyLayerViolation(sourceLayer, targetLayer);
            if (!classification || !sourceLayer || !targetLayer) {
                continue;
            }
            offenderZone = targetLayer.tierLabel;
            offenderRole =
                cubeById.get(edge.target)?.data.classInstance?.layerAnnotation ?? "UNKNOWN";
            depZone = sourceLayer.tierLabel;
            depRole =
                cubeById.get(edge.source)?.data.classInstance?.layerAnnotation ?? "UNKNOWN";
            kind = { kind: "LAYER_ORDER", severity: "MEDIUM" };
        }

        edgeViolationCount += 1;

        const dependsOn = buildEndpoint(edge.source, edge.sourceLabel, cubeById, depZone, depRole);

        const targetSummary = targetSummaryMap.get(edge.source);
        if (targetSummary) {
            targetSummary.count += 1;
        } else {
            targetSummaryMap.set(edge.source, { qualifiedName: dependsOn.qualifiedName, count: 1 });
        }

        addViolation(edge.target, edge.targetLabel, offenderZone, offenderRole, {
            edgeKey: edge.key,
            ruleId: classification.ruleId,
            ruleTitle: classification.ruleTitle,
            remediationHint: kind.remediationHint ?? classification.remediationHint,
            severity: kind.severity,
            kind: kind.kind,
            evidence: buildEvidence(
                cubeById.get(edge.target)?.data,
                findImportsOf(dependsOn, importsOf(edge.target)),
            ),
            dependsOn,
        });
    }

    let coverage: ViolationCoverage | undefined;
    let legacyRoles = false;

    if (isHexagonal) {
        coverage = { totalClasses: 0, byRole: {}, unclassified: 0, domainByPurityOnly: 0 };
        for (const cube of cubes) {
            const ring = ringByCubeId[cube.id];
            if (cube.isTest || !ring) {
                continue;
            }
            const { role } = ring;
            const roleSource = cube.data.classAnalysisInstance?.architecturalSignals?.roleSource;

            coverage.totalClasses += 1;
            coverage.byRole[role] = (coverage.byRole[role] ?? 0) + 1;
            if (role === "UNKNOWN") {
                coverage.unclassified += 1;
            } else if (role === "DOMAIN" && roleSource === "PURITY") {
                coverage.domainByPurityOnly += 1;
            }
            if (!roleSource) {
                legacyRoles = true;
            }

            // Legacy roles are not reliable enough, and PURITY does not declare a class as Domain.
            if (!ruleLanguage || !roleSource || roleSource === "PURITY") {
                continue;
            }
            const rules = EXTERNAL_RULES.filter((rule) => rule.roles.includes(role));
            if (rules.length === 0) {
                continue;
            }
            const unitImports = importsOf(cube.id);
            for (const rule of rules) {
                const imports = unitImports.filter((name) =>
                    matchesImportGroups(name, rule.groups, ruleLanguage),
                );
                if (imports.length === 0) {
                    continue;
                }
                externalViolationCount += 1;
                addViolation(cube.id, cube.displayName, ring.ringLabel, role, {
                    edgeKey: `external:${cube.id}:${rule.ruleId}`,
                    ruleId: rule.ruleId,
                    ruleTitle: rule.ruleTitle,
                    remediationHint: rule.remediationHint,
                    severity: rule.severity,
                    kind: "EXTERNAL_DEPENDENCY",
                    evidence: buildEvidence(cube.data, imports),
                    dependsOn: buildExternalEndpoint(imports[0], ruleLanguage),
                });
            }
        }
    }

    const groups = Array.from(groupMap.values());
    for (const group of groups) {
        group.violations.sort((a, b) => {
            const severityCmp = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
            if (severityCmp !== 0) return severityCmp;
            const ruleCmp = a.ruleId.localeCompare(b.ruleId);
            if (ruleCmp !== 0) return ruleCmp;
            return a.dependsOn.qualifiedName.localeCompare(b.dependsOn.qualifiedName);
        });
    }
    groups.sort((a, b) => {
        // Violations are already sorted, so the first one has the highest severity.
        const severityCmp =
            SEVERITY_RANK[a.violations[0].severity] - SEVERITY_RANK[b.violations[0].severity];
        if (severityCmp !== 0) return severityCmp;
        if (b.violations.length !== a.violations.length) {
            return b.violations.length - a.violations.length;
        }
        return a.offender.qualifiedName.localeCompare(b.offender.qualifiedName);
    });

    const summaryByRule = Array.from(ruleSummaryMap.values()).sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.ruleId.localeCompare(b.ruleId);
    });

    const topTargets = Array.from(targetSummaryMap.values())
        .filter((target) => target.count >= 2)
        .sort((a, b) => b.count - a.count || a.qualifiedName.localeCompare(b.qualifiedName))
        .slice(0, MAX_TOP_TARGETS);

    const gitMeta = projectData.gitMetadata ?? fallbackGitMetadata;
    const git =
        gitMeta && (gitMeta.branch || gitMeta.commitHash || gitMeta.repositoryUrl)
            ? {
                  ...(gitMeta.branch ? { branch: gitMeta.branch } : {}),
                  ...(gitMeta.commitHash ? { commitHash: gitMeta.commitHash } : {}),
                  ...(gitMeta.repositoryUrl ? { repositoryUrl: gitMeta.repositoryUrl } : {}),
              }
            : undefined;

    return {
        schemaVersion: 2,
        generatedAt,
        projectName: projectNameOverride?.trim() || projectData.projectName || "Untitled Project",
        ...(projectData.language ? { language: projectData.language } : {}),
        ...(projectData.rootPath && projectData.rootPath !== "."
            ? { rootPath: projectData.rootPath }
            : {}),
        ...(git ? { git } : {}),
        architecture,
        moduleScope,
        totalViolations: edgeViolationCount + externalViolationCount,
        edgeViolationCount,
        externalViolationCount,
        offenderCount: groups.length,
        summaryByRule,
        summaryBySeverity,
        topTargets,
        ...(coverage ? { coverage } : {}),
        legacyRoles,
        groups,
    };
}

const LANGUAGE_DISPLAY: Record<string, string> = {
    JAVA: "Java",
    TYPESCRIPT: "TypeScript",
    JAVASCRIPT: "JavaScript",
};

function formatLanguageLabel(language: string): string {
    return LANGUAGE_DISPLAY[language.toUpperCase()] ?? language;
}

function formatEvidence({ filePath, imports, sharedFile }: ViolationEvidence): string | null {
    if (!filePath && imports.length === 0) {
        return null;
    }
    const parts = [
        filePath ? `\`${filePath}\`` : null,
        imports.length > 0 ? `imports ${imports.map((name) => `\`${name}\``).join(", ")}` : null,
    ].filter(Boolean);
    return `${parts.join("; ")}${sharedFile ? " (the file declares several types)" : ""}`;
}

export function formatViolationReportMarkdown(report: ViolationReport): string {
    const archLabel =
        report.architecture === "hexagonal"
            ? "Hexagonal Architecture"
            : "Layered Architecture";
    const lines: string[] = [];

    lines.push(`# Architectural Violations Report (${archLabel})`);
    lines.push("");
    lines.push(`- **Project:** ${report.projectName}`);
    if (report.language) {
        lines.push(`- **Language:** ${formatLanguageLabel(report.language)}`);
    }
    if (report.rootPath) {
        lines.push(`- **Sub-project path:** \`${report.rootPath}\``);
    }
    lines.push(`- **Scope:** ${report.moduleScope ? `module \`${report.moduleScope}\`` : "full project"}`);
    if (report.git?.branch || report.git?.commitHash) {
        const gitParts = [
            report.git.branch ? `branch \`${report.git.branch}\`` : null,
            report.git.commitHash ? `commit \`${report.git.commitHash.slice(0, 8)}\`` : null,
        ].filter(Boolean);
        lines.push(`- **Git:** ${gitParts.join(", ")}`);
    }
    lines.push(
        `- **Summary:** ${report.totalViolations} violation${report.totalViolations === 1 ? "" : "s"} across ${report.offenderCount} class${report.offenderCount === 1 ? "" : "es"}`,
    );
    const { HIGH, MEDIUM, LOW } = report.summaryBySeverity;
    lines.push(`- **Severity:** ${HIGH} high, ${MEDIUM} medium, ${LOW} low`);
    if (report.coverage) {
        const { totalClasses, unclassified, domainByPurityOnly } = report.coverage;
        lines.push(
            `- **Coverage:** ${totalClasses} class${totalClasses === 1 ? "" : "es"}, ${unclassified} unclassified, ${domainByPurityOnly} assumed Domain only because they use no framework`,
        );
    }
    if (report.legacyRoles) {
        lines.push("> Roles come from an older analysis. Re-run the analysis to apply the current rules.");
    }

    lines.push("");
    lines.push("## Rules Checked");
    if (report.architecture === "hexagonal") {
        lines.push("- **Domain (Ring 0)** may only depend on Domain, Outbound/generic Ports, or Inbound Ports declared in Domain. It must not use frameworks or SDKs.");
        lines.push("- **Application (Ring 1)** and **Ports (Ring 2)** may not depend on **Adapters (Ring 3)**, web, persistence or SDK types.");
        lines.push("- **Adapters (Ring 3)** may depend on any inner ring.");
        lines.push("- Unclassified classes are not evaluated. Framework and SDK rules apply to Java, TypeScript and JavaScript projects.");
    } else {
        lines.push("- Allowed flow: **Controllers → Services → Repositories → Entities & Documents**.");
        lines.push("- A lower tier must not depend on a higher tier (reverse-layer dependency).");
    }

    if (report.summaryByRule.length > 0) {
        lines.push("");
        lines.push("## Breakdown by Rule");
        for (const item of report.summaryByRule) {
            lines.push(`- **${item.title}** (\`${item.ruleId}\`): ${item.count}`);
        }
    }

    if (report.topTargets.length > 0) {
        lines.push("");
        lines.push("## Most Repeated Targets");
        for (const target of report.topTargets) {
            lines.push(`- \`${target.qualifiedName}\`: ${target.count} violations`);
        }
    }

    lines.push("");
    lines.push("## Violations by Offending Class");
    if (report.groups.length === 0) {
        lines.push("No architectural violations detected in the current scope.");
    } else {
        report.groups.forEach((group, idx) => {
            const count = group.violations.length;
            const roleTag =
                group.offender.role && group.offender.role !== "UNKNOWN"
                    ? `${group.offender.zone} · ${group.offender.role}`
                    : group.offender.zone;
            lines.push("");
            lines.push(
                `### ${idx + 1}. \`${group.offender.qualifiedName}\` (${roleTag}) — ${count} violation${count === 1 ? "" : "s"}`,
            );
            const { roleSource, roleEvidence } = group.offender;
            if (roleSource) {
                lines.push(`- Role reason: ${roleSource}${roleEvidence ? ` (${roleEvidence})` : ""}`);
            }
            for (const violation of group.violations) {
                const depRoleTag =
                    violation.dependsOn.role && violation.dependsOn.role !== "UNKNOWN"
                        ? `${violation.dependsOn.zone} · ${violation.dependsOn.role}`
                        : violation.dependsOn.zone;
                lines.push(
                    `- [${violation.severity}] Depends on \`${violation.dependsOn.qualifiedName}\` (${depRoleTag}) — \`${violation.ruleId}\` / \`${violation.kind}\`: ${violation.remediationHint}`,
                );
                const evidence = formatEvidence(violation.evidence);
                if (evidence) {
                    lines.push(`  - Evidence: ${evidence}`);
                }
            }
        });
    }

    if (report.totalViolations > 0) {
        lines.push("");
        lines.push("## Suggested Remediation Workflow");
        lines.push("1. Open each offending class above and inspect the imports/references to the listed target classes.");
        lines.push("2. Confirm each finding is a real architectural boundary leak (not a heuristic role/layer misclassification).");
        lines.push("3. Refactor starting from the top hotspots using the suggested pattern while preserving public contracts and tests.");
    }

    return `${lines.join("\n")}\n`;
}

export function formatViolationReportJson(report: ViolationReport): string {
    return `${JSON.stringify(report, null, 2)}\n`;
}

export function buildViolationExportFilename(
    report: ViolationReport,
    ext: "md" | "json",
): string {
    const slugify = (value: string) =>
        value
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "project";

    const parts = [slugify(report.projectName)];
    if (report.moduleScope) {
        parts.push(slugify(report.moduleScope));
    }
    parts.push(report.architecture, "violations");
    return `${parts.join("-")}.${ext}`;
}
