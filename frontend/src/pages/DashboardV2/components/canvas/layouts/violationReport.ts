import type { GitMetadataDTO } from "../../../../../types/GitMetadata.ts";
import type { ProjectAnalysisDTO } from "../../../../../types/ProjectAnalysisInstance.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";
import type {
    CubeLayerInfo,
    CubeRingInfo,
    DependencyEdge,
    SceneLayoutMode,
} from "./types.ts";
import { isHexagonalViolation, isLayerViolation } from "./shared.ts";

export type ViolationArchitecture = "hexagonal" | "layers";

export type ViolationRuleId =
    | "HEX_DOMAIN_TO_ADAPTER"
    | "HEX_DOMAIN_TO_APPLICATION"
    | "HEX_DOMAIN_TO_INBOUND_PORT"
    | "HEX_APPLICATION_TO_ADAPTER"
    | "HEX_PORT_TO_ADAPTER"
    | "LAYER_REVERSE_DEPENDENCY";

export interface ViolationEndpoint {
    id: string;
    name: string;
    qualifiedName: string;
    packageName: string;
    zone: string;
    role: string;
}

export interface ViolationDependency {
    edgeKey: string;
    ruleId: ViolationRuleId;
    ruleTitle: string;
    remediationHint: string;
    dependsOn: ViolationEndpoint;
}

export interface ViolationGroup {
    offender: ViolationEndpoint;
    violations: ViolationDependency[];
}

export interface ViolationRuleSummary {
    ruleId: ViolationRuleId;
    title: string;
    count: number;
}

export interface ViolationReport {
    schemaVersion: 1;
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
    offenderCount: number;
    summaryByRule: ViolationRuleSummary[];
    groups: ViolationGroup[];
}

interface RuleClassification {
    ruleId: ViolationRuleId;
    ruleTitle: string;
    remediationHint: string;
}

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

    const groupMap = new Map<string, ViolationGroup>();
    const ruleSummaryMap = new Map<ViolationRuleId, ViolationRuleSummary>();
    let totalViolations = 0;

    for (const edge of allEdges) {
        let classification: RuleClassification | null = null;
        let offenderZone = "Unknown";
        let offenderRole = "UNKNOWN";
        let depZone = "Unknown";
        let depRole = "UNKNOWN";

        if (architecture === "hexagonal") {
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
        }

        totalViolations += 1;

        const existingSummary = ruleSummaryMap.get(classification.ruleId);
        if (existingSummary) {
            existingSummary.count += 1;
        } else {
            ruleSummaryMap.set(classification.ruleId, {
                ruleId: classification.ruleId,
                title:
                    architecture === "layers"
                        ? "Reverse-layer dependency"
                        : classification.ruleTitle,
                count: 1,
            });
        }

        let group = groupMap.get(edge.target);
        if (!group) {
            group = {
                offender: buildEndpoint(
                    edge.target,
                    edge.targetLabel,
                    cubeById,
                    offenderZone,
                    offenderRole,
                ),
                violations: [],
            };
            groupMap.set(edge.target, group);
        }

        group.violations.push({
            edgeKey: edge.key,
            ruleId: classification.ruleId,
            ruleTitle: classification.ruleTitle,
            remediationHint: classification.remediationHint,
            dependsOn: buildEndpoint(
                edge.source,
                edge.sourceLabel,
                cubeById,
                depZone,
                depRole,
            ),
        });
    }

    const groups = Array.from(groupMap.values());
    for (const group of groups) {
        group.violations.sort((a, b) => {
            const ruleCmp = a.ruleId.localeCompare(b.ruleId);
            if (ruleCmp !== 0) return ruleCmp;
            return a.dependsOn.qualifiedName.localeCompare(b.dependsOn.qualifiedName);
        });
    }
    groups.sort((a, b) => {
        if (b.violations.length !== a.violations.length) {
            return b.violations.length - a.violations.length;
        }
        return a.offender.qualifiedName.localeCompare(b.offender.qualifiedName);
    });

    const summaryByRule = Array.from(ruleSummaryMap.values()).sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.ruleId.localeCompare(b.ruleId);
    });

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
        schemaVersion: 1,
        generatedAt,
        projectName: projectNameOverride?.trim() || projectData.projectName || "Untitled Project",
        ...(projectData.language ? { language: projectData.language } : {}),
        ...(projectData.rootPath && projectData.rootPath !== "."
            ? { rootPath: projectData.rootPath }
            : {}),
        ...(git ? { git } : {}),
        architecture,
        moduleScope,
        totalViolations,
        offenderCount: groups.length,
        summaryByRule,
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

    lines.push("");
    lines.push("## Rules Checked");
    if (report.architecture === "hexagonal") {
        lines.push("- **Domain (Ring 0)** may only depend on Domain or Outbound/generic Ports (never Application, Inbound Ports, or Adapters).");
        lines.push("- **Application (Ring 1)** and **Ports (Ring 2)** may not depend on **Adapters (Ring 3)**.");
        lines.push("- **Adapters (Ring 3)** may depend on any inner ring.");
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
            for (const violation of group.violations) {
                const depRoleTag =
                    violation.dependsOn.role && violation.dependsOn.role !== "UNKNOWN"
                        ? `${violation.dependsOn.zone} · ${violation.dependsOn.role}`
                        : violation.dependsOn.zone;
                lines.push(
                    `- Depends on \`${violation.dependsOn.qualifiedName}\` (${depRoleTag}) — \`${violation.ruleId}\`: ${violation.remediationHint}`,
                );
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
