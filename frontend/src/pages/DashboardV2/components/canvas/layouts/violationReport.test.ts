import { describe, expect, it } from "vitest";
import { makeProjectDTO, makeUnit } from "../../../../../test/fixtures.ts";
import type { UnitFixtureOptions } from "../../../../../test/fixtures.ts";
import type { ProcessedClassInstance } from "../../../../../types/ProcessedClassInstance.ts";
import type { ProjectLanguage } from "../../../../../types/ProjectAnalysisInstance.ts";
import { LayerAnnotation } from "../../../../../types/class/LayerAnnotation.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";
import type { CubeLayerInfo, CubeRingInfo, DependencyEdge } from "./types.ts";
import { buildDependencyEdges, computeSceneLayout } from "./index.ts";
import {
    buildViolationExportFilename,
    buildViolationReport,
    formatViolationReportJson,
    formatViolationReportMarkdown,
} from "./violationReport.ts";
import type { ViolationReport } from "./violationReport.ts";

function makeVisual(
    id: string,
    name: string,
    packageName: string,
    layerAnnotation?: LayerAnnotation,
): CompUnitVisual {
    return {
        id,
        displayName: name,
        position: [0, 0, 0],
        size: [1, 1, 1],
        rowIdx: 0,
        data: makeUnit({
            name,
            packageName,
            qualifiedName: `${packageName}.${name}`,
            ...(layerAnnotation ? { layerAnnotation } : {}),
        }),
    };
}

function makeEdge(source: string, sourceLabel: string, target: string, targetLabel: string): DependencyEdge {
    return {
        key: `${source}->${target}`,
        source,
        target,
        sourceLabel,
        targetLabel,
        from: [0, 0, 0],
        to: [1, 1, 1],
    };
}

describe("violationReport", () => {
    it("returns null for layouts without violation rules (codeCity)", () => {
        const report = buildViolationReport({
            projectData: makeProjectDTO(),
            layoutMode: "codeCity",
            moduleScope: null,
            cubes: [],
            allEdges: [],
            ringByCubeId: {},
            layerByCubeId: {},
        });
        expect(report).toBeNull();
    });

    it("classifies hexagonal violations, groups by offender hotspots, and formats Markdown & JSON", () => {
        const orderId = "com.acme.order.domain.Order";
        const useCaseId = "com.acme.order.app.CreateOrderUseCase";
        const jpaRepoId = "com.acme.order.infra.JpaOrderRepository";
        const restClientId = "com.acme.order.infra.PaymentHttpClient";
        const inboundPortId = "com.acme.order.port.CreateOrderPort";

        const cubes = [
            makeVisual(orderId, "Order", "com.acme.order.domain", LayerAnnotation.ENTITY),
            makeVisual(useCaseId, "CreateOrderUseCase", "com.acme.order.app", LayerAnnotation.SERVICE),
            makeVisual(jpaRepoId, "JpaOrderRepository", "com.acme.order.infra", LayerAnnotation.REPOSITORY),
            makeVisual(restClientId, "PaymentHttpClient", "com.acme.order.infra", LayerAnnotation.OTHER),
            makeVisual(inboundPortId, "CreateOrderPort", "com.acme.order.port"),
        ];

        const ringByCubeId: Record<string, CubeRingInfo> = {
            [orderId]: { ringIndex: 0, ringLabel: "Domain", role: "DOMAIN", isPort: false },
            [useCaseId]: { ringIndex: 1, ringLabel: "Application", role: "APPLICATION", isPort: false },
            [jpaRepoId]: { ringIndex: 3, ringLabel: "Adapters", role: "DRIVEN_ADAPTER", isPort: false },
            [restClientId]: { ringIndex: 3, ringLabel: "Adapters", role: "DRIVEN_ADAPTER", isPort: false },
            [inboundPortId]: { ringIndex: 2, ringLabel: "Ports", role: "INBOUND_PORT", isPort: true },
        };

        const allEdges: DependencyEdge[] = [
            // Order (Domain) depends on JpaOrderRepository (Adapter) -> HEX_DOMAIN_TO_ADAPTER
            makeEdge(jpaRepoId, "JpaOrderRepository", orderId, "Order"),
            // Order (Domain) depends on CreateOrderPort (Inbound Port) -> HEX_DOMAIN_TO_INBOUND_PORT
            makeEdge(inboundPortId, "CreateOrderPort", orderId, "Order"),
            // CreateOrderUseCase (Application) depends on PaymentHttpClient (Adapter) -> HEX_APPLICATION_TO_ADAPTER
            makeEdge(restClientId, "PaymentHttpClient", useCaseId, "CreateOrderUseCase"),
            // Valid: Adapter depends on Domain -> NOT a violation
            makeEdge(orderId, "Order", jpaRepoId, "JpaOrderRepository"),
        ];

        const projectData = {
            ...makeProjectDTO(),
            projectName: "Acme Shop",
            language: "JAVA" as const,
            gitMetadata: { branch: "main", commitHash: "abcdef1234567890" },
        };

        const report = buildViolationReport({
            projectData,
            layoutMode: "concentric",
            moduleScope: "order",
            cubes,
            allEdges,
            ringByCubeId,
            layerByCubeId: {},
            generatedAt: "2026-01-01T00:00:00.000Z",
        });

        expect(report).not.toBeNull();
        expect(report!.architecture).toBe("hexagonal");
        expect(report!.totalViolations).toBe(3);
        expect(report!.offenderCount).toBe(2);
        // Hotspot ordering: Order (2 violations) before CreateOrderUseCase (1 violation)
        expect(report!.groups[0].offender.id).toBe(orderId);
        expect(report!.groups[0].violations).toHaveLength(2);
        expect(report!.groups[0].violations.map((v) => v.ruleId)).toEqual([
            "HEX_DOMAIN_TO_ADAPTER",
            "HEX_DOMAIN_TO_INBOUND_PORT",
        ]);
        expect(report!.groups[1].offender.id).toBe(useCaseId);
        expect(report!.groups[1].violations[0].ruleId).toBe("HEX_APPLICATION_TO_ADAPTER");

        const md = formatViolationReportMarkdown(report!);
        expect(md).toContain("# Architectural Violations Report (Hexagonal Architecture)");
        expect(md).toContain("- **Project:** Acme Shop");
        expect(md).toContain("- **Language:** Java");
        expect(md).toContain("- **Scope:** module `order`");
        expect(md).toContain("branch `main`, commit `abcdef12`");
        expect(md).toContain("3 violations across 2 classes");
        expect(md).toContain("`com.acme.order.domain.Order` (Domain · DOMAIN) — 2 violations");
        expect(md).toContain("`HEX_DOMAIN_TO_ADAPTER`");
        expect(md).toContain("## Suggested Remediation Workflow");

        const parsedJson = JSON.parse(formatViolationReportJson(report!));
        expect(parsedJson.schemaVersion).toBe(2);
        expect(parsedJson.totalViolations).toBe(3);
        expect(parsedJson.groups).toHaveLength(2);

        expect(buildViolationExportFilename(report!, "md")).toBe(
            "acme-shop-order-hexagonal-violations.md",
        );
        expect(buildViolationExportFilename(report!, "json")).toBe(
            "acme-shop-order-hexagonal-violations.json",
        );
    });

    it("classifies reverse-layer violations separately from hexagonal rules", () => {
        const entityId = "com.acme.entity.OrderEntity";
        const serviceId = "com.acme.service.OrderService";
        const controllerId = "com.acme.web.OrderController";

        const cubes = [
            makeVisual(entityId, "OrderEntity", "com.acme.entity", LayerAnnotation.ENTITY),
            makeVisual(serviceId, "OrderService", "com.acme.service", LayerAnnotation.SERVICE),
            makeVisual(controllerId, "OrderController", "com.acme.web", LayerAnnotation.CONTROLLER),
        ];

        const layerByCubeId: Record<string, CubeLayerInfo> = {
            [controllerId]: { tierIndex: 0, tierLabel: "Controllers" },
            [serviceId]: { tierIndex: 1, tierLabel: "Services" },
            [entityId]: { tierIndex: 3, tierLabel: "Entities & Documents" },
        };

        const allEdges: DependencyEdge[] = [
            // Invalid: Entity (3) depends on Service (1)
            makeEdge(serviceId, "OrderService", entityId, "OrderEntity"),
            // Valid: Controller (0) depends on Service (1)
            makeEdge(serviceId, "OrderService", controllerId, "OrderController"),
        ];

        const report = buildViolationReport({
            projectData: makeProjectDTO(),
            layoutMode: "layers",
            moduleScope: null,
            cubes,
            allEdges,
            ringByCubeId: {},
            layerByCubeId,
            generatedAt: "2026-01-01T00:00:00.000Z",
        });

        expect(report).not.toBeNull();
        expect(report!.architecture).toBe("layers");
        expect(report!.totalViolations).toBe(1);
        expect(report!.groups[0].offender.id).toBe(entityId);
        expect(report!.groups[0].violations[0].ruleId).toBe("LAYER_REVERSE_DEPENDENCY");

        const md = formatViolationReportMarkdown(report!);
        expect(md).toContain("# Architectural Violations Report (Layered Architecture)");
        expect(md).toContain("Controllers → Services → Repositories → Entities & Documents");
        expect(md).toContain("`LAYER_REVERSE_DEPENDENCY`");
        expect(buildViolationExportFilename(report!, "md")).toBe("acme-shop-layers-violations.md");
    });

    it("covers HEX_DOMAIN_TO_APPLICATION, HEX_PORT_TO_ADAPTER, and monorepo fallbacks", () => {
        const domainId = "com.acme.domain.Invoice";
        const appId = "com.acme.app.InvoiceService";
        const portId = "com.acme.port.InvoiceRepository";
        const adapterId = "com.acme.infra.SqlInvoiceAdapter";

        const cubes = [
            makeVisual(domainId, "Invoice", "com.acme.domain", LayerAnnotation.ENTITY),
            makeVisual(appId, "InvoiceService", "com.acme.app", LayerAnnotation.SERVICE),
            makeVisual(portId, "InvoiceRepository", "com.acme.port"),
            makeVisual(adapterId, "SqlInvoiceAdapter", "com.acme.infra", LayerAnnotation.REPOSITORY),
        ];

        const ringByCubeId: Record<string, CubeRingInfo> = {
            [domainId]: { ringIndex: 0, ringLabel: "Domain", role: "DOMAIN", isPort: false },
            [appId]: { ringIndex: 1, ringLabel: "Application", role: "APPLICATION", isPort: false },
            [portId]: { ringIndex: 2, ringLabel: "Ports", role: "OUTBOUND_PORT", isPort: true },
            [adapterId]: { ringIndex: 3, ringLabel: "Adapters", role: "DRIVEN_ADAPTER", isPort: false },
        };

        const allEdges: DependencyEdge[] = [
            makeEdge(appId, "InvoiceService", domainId, "Invoice"),
            makeEdge(adapterId, "SqlInvoiceAdapter", portId, "InvoiceRepository"),
        ];

        const report = buildViolationReport({
            projectData: { ...makeProjectDTO(), projectName: "billing", rootPath: "services/billing" },
            projectNameOverride: "Acme Monorepo / services/billing",
            fallbackGitMetadata: { branch: "develop", commitHash: "1234567890abcdef" },
            layoutMode: "concentric",
            moduleScope: null,
            cubes,
            allEdges,
            ringByCubeId,
            layerByCubeId: {},
            generatedAt: "2026-01-01T00:00:00.000Z",
        });

        expect(report).not.toBeNull();
        expect(report!.projectName).toBe("Acme Monorepo / services/billing");
        expect(report!.git).toEqual({ branch: "develop", commitHash: "1234567890abcdef" });
        const ruleIds = report!.groups.flatMap((g) => g.violations.map((v) => v.ruleId)).sort();
        expect(ruleIds).toEqual(["HEX_DOMAIN_TO_APPLICATION", "HEX_PORT_TO_ADAPTER"]);
    });
});

function buildReport(
    units: ProcessedClassInstance[],
    options: { language?: ProjectLanguage; moduleScope?: string; layoutMode?: "concentric" | "layers" } = {},
): ViolationReport {
    const { language, moduleScope = null, layoutMode = "concentric" } = options;
    const projectData = makeProjectDTO({
        controllers: [],
        services: units.filter((u) => u.classInstance.layerAnnotation !== LayerAnnotation.ENTITY),
        repositories: [],
        entities: units.filter((u) => u.classInstance.layerAnnotation === LayerAnnotation.ENTITY),
        documents: [],
        otherClasses: [],
        testClasses: [],
        ...(language ? { language } : {}),
    });
    const layout = computeSceneLayout(projectData, layoutMode, { moduleFilter: moduleScope });
    return buildViolationReport({
        projectData,
        layoutMode,
        moduleScope,
        cubes: layout.cubes,
        allEdges: buildDependencyEdges(layout.cubes, layout.classPosMap),
        ringByCubeId: layout.ringByCubeId,
        layerByCubeId: layout.layerByCubeId,
        generatedAt: "2026-01-01T00:00:00.000Z",
    })!;
}

function violationsOf(report: ViolationReport) {
    return report.groups.flatMap((group) => group.violations);
}

const APPLICATION_UNIT: UnitFixtureOptions = {
    name: "OrderService",
    packageName: "com.acme.orders.application",
    layerAnnotation: LayerAnnotation.SERVICE,
    hexagonalRole: "APPLICATION",
    explicitLayer: "APPLICATION",
    roleSource: "EXPLICIT_LAYER",
    roleEvidence: "application",
};

const DOMAIN_UNIT: UnitFixtureOptions = {
    name: "Order",
    packageName: "com.acme.orders.domain",
    layerAnnotation: LayerAnnotation.OTHER,
    hexagonalRole: "DOMAIN",
    explicitLayer: "DOMAIN",
    roleSource: "EXPLICIT_LAYER",
    roleEvidence: "domain",
};

const ADAPTER_UNIT: UnitFixtureOptions = {
    name: "DateUtils",
    packageName: "com.acme.orders.infrastructure.utils",
    layerAnnotation: LayerAnnotation.OTHER,
    hexagonalRole: "DRIVEN_ADAPTER",
    explicitLayer: "INFRASTRUCTURE",
    roleSource: "EXPLICIT_LAYER",
    roleEvidence: "infrastructure",
};

const ADAPTER_ID = "com.acme.orders.infrastructure.utils.DateUtils";
const MISPLACED_HINT =
    "This class is probably misplaced: it has no framework, SDK or adapter dependencies. Confirm it holds no infrastructure details, then move it to Domain, Application or a shared module. Do not create a port for it.";

/** Application class that depends on a single adapter described by `target`. */
function applicationTo(target: UnitFixtureOptions, extraUnits: ProcessedClassInstance[] = [], moduleScope?: string) {
    const report = buildReport(
        [
            makeUnit({ ...APPLICATION_UNIT, classDependencies: [ADAPTER_ID] }),
            makeUnit({ ...ADAPTER_UNIT, ...target }),
            ...extraUnits,
        ],
        { language: "JAVA", moduleScope },
    );
    expect(report.edgeViolationCount).toBe(1);
    return violationsOf(report)[0];
}

describe("violation kind, severity and remediation", () => {
    it.each<[string, UnitFixtureOptions]>([
        ["@Entity", { annotations: ["Entity"] }],
        ["a fully qualified annotation", { annotations: ["jakarta.persistence.Embeddable"] }],
        ["the DOCUMENT layer", { layerAnnotation: LayerAnnotation.DOCUMENT }],
        ["the ENTITY layer", { layerAnnotation: LayerAnnotation.ENTITY }],
        ["the REPOSITORY layer", { layerAnnotation: LayerAnnotation.REPOSITORY }],
        ["@Repository even when the class is also a configuration", { annotations: ["Configuration", "Repository"] }],
        ["@Entity even when the class is also pure", { annotations: ["Entity"], domainPure: true }],
    ])("reports PERSISTENCE_LEAK for targets with %s", (_label, target) => {
        expect(applicationTo(target)).toMatchObject({
            ruleId: "HEX_APPLICATION_TO_ADAPTER",
            kind: "PERSISTENCE_LEAK",
            severity: "HIGH",
            remediationHint:
                "Depend on an outbound port that exposes domain types, and keep persistence types inside the adapter.",
        });
    });

    it("reports CONFIG_LEAK for configuration classes", () => {
        for (const annotation of ["Configuration", "ConfigurationProperties"]) {
            // Pure on purpose: CONFIG_LEAK takes precedence over MISPLACED_TYPE
            expect(applicationTo({ annotations: [annotation], domainPure: true })).toMatchObject({
                kind: "CONFIG_LEAK",
                severity: "MEDIUM",
                remediationHint:
                    "Inject a small typed object with only the values this class needs instead of the configuration class.",
            });
        }
    });

    it("reports MISPLACED_TYPE for pure utilities without technical dependencies", () => {
        expect(
            applicationTo({ domainPure: true, classifiedDependencies: { JAVA_STANDARD: ["java.time.Instant"] } }),
        ).toMatchObject({ kind: "MISPLACED_TYPE", severity: "LOW", remediationHint: MISPLACED_HINT });
    });

    it.each<[string, UnitFixtureOptions]>([
        ["it imports an SDK", { classifiedDependencies: { EXTERNAL_UNKNOWN: ["com.stripe.Stripe"] } }],
        ["it opens network connections", { classifiedDependencies: { JAVA_STANDARD: ["java.net.http.HttpClient"] } }],
        ["it imports java.net with a wildcard", { classifiedDependencies: { JAVA_STANDARD: ["java.net.*"] } }],
        ["it extends another type", { superClasses: ["BaseClient"] }],
        ["it implements an interface", { implementedInterfaces: ["PaymentPort"] }],
        ["the backend did not mark it as pure", { domainPure: false }],
        ["purity is missing", { domainPure: undefined }],
    ])("keeps ADAPTER_DEPENDENCY when %s", (_label, target) => {
        expect(applicationTo({ domainPure: true, ...target })).toMatchObject({
            kind: "ADAPTER_DEPENDENCY",
            severity: "HIGH",
            remediationHint: expect.stringContaining("outbound port interface"),
        });
    });

    it("looks up adapter dependencies outside the module filter", () => {
        const billingAdapter = makeUnit({
            ...ADAPTER_UNIT,
            name: "BillingClient",
            packageName: "com.acme.billing.infrastructure",
        });
        const violation = applicationTo(
            { domainPure: true, classDependencies: ["com.acme.billing.infrastructure.BillingClient"] },
            [billingAdapter],
            "orders",
        );
        expect(violation.kind).toBe("ADAPTER_DEPENDENCY");
    });

    it("classifies a pure helper in TypeScript as misplaced unless it uses network or SDK imports", () => {
        const misplaced = buildReport(
            [
                makeUnit({ ...APPLICATION_UNIT, classDependencies: [ADAPTER_ID] }),
                makeUnit({ ...ADAPTER_UNIT, domainPure: true }),
            ],
            { language: "TYPESCRIPT" },
        );
        expect(violationsOf(misplaced)[0].kind).toBe("MISPLACED_TYPE");

        const httpClient = buildReport(
            [
                makeUnit({ ...APPLICATION_UNIT, classDependencies: [ADAPTER_ID] }),
                makeUnit({
                    ...ADAPTER_UNIT,
                    domainPure: true,
                    classifiedDependencies: { NODE_STANDARD: ["node:http"] },
                }),
            ],
            { language: "TYPESCRIPT" },
        );
        expect(violationsOf(httpClient)[0].kind).toBe("ADAPTER_DEPENDENCY");
    });

    it("reports INWARD_RULE for Domain to Application even when the target is pure", () => {
        const report = buildReport([
            makeUnit({ ...DOMAIN_UNIT, classDependencies: ["com.acme.orders.application.OrderService"] }),
            makeUnit({ ...APPLICATION_UNIT, domainPure: true }),
        ]);
        expect(violationsOf(report)).toEqual([
            expect.objectContaining({ ruleId: "HEX_DOMAIN_TO_APPLICATION", kind: "INWARD_RULE", severity: "HIGH" }),
        ]);
    });

    it("reports LAYER_ORDER without hexagonal data in layers mode", () => {
        const report = buildReport(
            [
                makeUnit({
                    ...DOMAIN_UNIT,
                    layerAnnotation: LayerAnnotation.ENTITY,
                    classDependencies: ["com.acme.orders.application.OrderService"],
                    classifiedDependencies: { SPRING: ["org.springframework.stereotype.Component"] },
                }),
                makeUnit(APPLICATION_UNIT),
            ],
            { layoutMode: "layers" },
        );
        expect(violationsOf(report)).toEqual([
            expect.objectContaining({ kind: "LAYER_ORDER", severity: "MEDIUM" }),
        ]);
        expect(report).not.toHaveProperty("coverage");
        expect(report.legacyRoles).toBe(false);
        expect(formatViolationReportMarkdown(report)).not.toContain("Role reason");
    });
});

describe("external dependency rules", () => {
    const externalOf = (unit: UnitFixtureOptions, language?: ProjectLanguage) =>
        violationsOf(buildReport([makeUnit(unit)], { language }));

    it("reports one violation per class and rule with every matching import", () => {
        const report = buildReport([
            makeUnit({
                ...DOMAIN_UNIT,
                classifiedDependencies: {
                    SPRING: [
                        "org.springframework.stereotype.Component",
                        "org.springframework.beans.factory.annotation.Value",
                    ],
                    JAVA_STANDARD: ["java.util.List"],
                },
            }),
        ]);
        expect(report).toMatchObject({ totalViolations: 1, edgeViolationCount: 0, externalViolationCount: 1 });
        expect(violationsOf(report)).toEqual([
            {
                edgeKey: "external:com.acme.orders.domain.Order:HEX_DOMAIN_USES_FRAMEWORK",
                ruleId: "HEX_DOMAIN_USES_FRAMEWORK",
                ruleTitle: "Domain uses a framework or SDK",
                remediationHint:
                    "Keep Domain free of frameworks: register the class as a bean from configuration, or move the technical code to an adapter behind an outbound port.",
                severity: "HIGH",
                kind: "EXTERNAL_DEPENDENCY",
                evidence: {
                    imports: [
                        "org.springframework.beans.factory.annotation.Value",
                        "org.springframework.stereotype.Component",
                    ],
                    sharedFile: false,
                },
                dependsOn: {
                    id: "external:org.springframework.beans.factory.annotation.Value",
                    name: "Value",
                    qualifiedName: "org.springframework.beans.factory.annotation.Value",
                    packageName: "org.springframework.beans.factory.annotation",
                    zone: "External",
                    role: "EXTERNAL",
                },
            },
        ]);
    });

    it("names wildcard and static imports after the package or type", () => {
        const dependsOn = (imported: string) =>
            externalOf({ ...DOMAIN_UNIT, classifiedDependencies: { JAVA_STANDARD: [imported] } })[0].dependsOn;
        expect(dependsOn("jakarta.persistence.*")).toMatchObject({
            name: "persistence.*",
            packageName: "jakarta.persistence",
        });
        expect(dependsOn("org.springframework.http.HttpStatus.OK")).toMatchObject({
            name: "HttpStatus",
            packageName: "org.springframework.http",
        });
    });

    it("separates SDK from web and persistence imports in Application", () => {
        const violations = externalOf({
            ...APPLICATION_UNIT,
            classifiedDependencies: {
                EXTERNAL_KNOWN: ["com.stripe.model.Charge"],
                JAVA_STANDARD: ["jakarta.servlet.http.HttpServletRequest"],
            },
        });
        expect(violations.map((v) => [v.ruleId, v.severity])).toEqual([
            ["HEX_APPLICATION_USES_SDK", "HIGH"],
            ["HEX_APPLICATION_USES_WEB_OR_PERSISTENCE", "MEDIUM"],
        ]);
    });

    it("allows common Spring annotations and pagination types in Application", () => {
        expect(
            externalOf({
                ...APPLICATION_UNIT,
                classifiedDependencies: {
                    SPRING: [
                        "org.springframework.stereotype.Service",
                        "org.springframework.transaction.annotation.Transactional",
                        "org.springframework.data.domain.Page",
                    ],
                },
            }),
        ).toEqual([]);
    });

    it("checks the types exposed by every kind of port", () => {
        for (const hexagonalRole of ["PORT", "INBOUND_PORT", "OUTBOUND_PORT"] as const) {
            const port: UnitFixtureOptions = {
                name: "OrderPort",
                packageName: "com.acme.orders.application.ports",
                layerAnnotation: LayerAnnotation.OTHER,
                hexagonalRole,
                roleSource: "PORT_RULE",
            };
            expect(
                externalOf({ ...port, classifiedDependencies: { SPRING: ["org.springframework.data.domain.Page"] } }),
            ).toEqual([]);
            expect(
                externalOf({
                    ...port,
                    classifiedDependencies: { JAVA_STANDARD: ["jakarta.servlet.http.HttpServletRequest"] },
                }),
            ).toEqual([expect.objectContaining({ ruleId: "HEX_PORT_EXPOSES_FRAMEWORK", severity: "HIGH" })]);
        }
    });

    it("skips purity-only Domain and adapters, and applies language-matched rules for TypeScript and Java", () => {
        const javaSdkImport = { EXTERNAL_UNKNOWN: ["com.stripe.Stripe"] };
        expect(externalOf({ ...DOMAIN_UNIT, roleSource: "PURITY", classifiedDependencies: javaSdkImport })).toEqual([]);
        expect(externalOf({ ...ADAPTER_UNIT, classifiedDependencies: javaSdkImport })).toEqual([]);

        // Java prefixes do not trigger in TypeScript projects, while Node framework/SDK prefixes do.
        expect(externalOf({ ...DOMAIN_UNIT, classifiedDependencies: javaSdkImport }, "TYPESCRIPT")).toEqual([]);
        expect(externalOf({ ...DOMAIN_UNIT, classifiedDependencies: javaSdkImport }, "JAVA")).toHaveLength(1);

        const tsDomainNest = externalOf(
            { ...DOMAIN_UNIT, classifiedDependencies: { NODE_FRAMEWORK: ["@nestjs/common"] } },
            "TYPESCRIPT",
        );
        expect(tsDomainNest).toHaveLength(1);
        expect(tsDomainNest[0]).toMatchObject({
            ruleId: "HEX_DOMAIN_USES_FRAMEWORK",
            severity: "HIGH",
            dependsOn: { name: "@nestjs/common", packageName: "@nestjs/common", zone: "External" },
        });

        const tsAppSdk = externalOf(
            { ...APPLICATION_UNIT, classifiedDependencies: { EXTERNAL_KNOWN: ["stripe", "kafkajs"] } },
            "TYPESCRIPT",
        );
        expect(tsAppSdk).toHaveLength(1);
        expect(tsAppSdk[0]).toMatchObject({
            ruleId: "HEX_APPLICATION_USES_SDK",
            severity: "HIGH",
        });

        const jsPortPersistence = externalOf(
            {
                ...DOMAIN_UNIT,
                name: "OrderPort",
                hexagonalRole: "OUTBOUND_PORT",
                roleSource: "PORT_RULE",
                roleEvidence: "Port",
                classifiedDependencies: { EXTERNAL_KNOWN: ["typeorm/repository"] },
            },
            "JAVASCRIPT",
        );
        expect(jsPortPersistence).toHaveLength(1);
        expect(jsPortPersistence[0]).toMatchObject({
            ruleId: "HEX_PORT_EXPOSES_FRAMEWORK",
            dependsOn: { name: "repository", packageName: "typeorm" },
        });
    });

    it("flags org.mongodb persistence imports in Java Domain and Application", () => {
        const domainMongo = externalOf(
            { ...DOMAIN_UNIT, classifiedDependencies: { EXTERNAL_KNOWN: ["org.mongodb.client.MongoClient"] } },
            "JAVA",
        );
        expect(domainMongo).toHaveLength(1);
        expect(domainMongo[0].ruleId).toBe("HEX_DOMAIN_USES_FRAMEWORK");

        const appMongo = externalOf(
            { ...APPLICATION_UNIT, classifiedDependencies: { EXTERNAL_KNOWN: ["org.mongodb.client.MongoCollection"] } },
            "JAVA",
        );
        expect(appMongo).toHaveLength(1);
        expect(appMongo[0].ruleId).toBe("HEX_APPLICATION_USES_WEB_OR_PERSISTENCE");
    });

    it("opens legacy analyses without role reasons or classified dependencies", () => {
        const report = buildReport([makeUnit({ ...DOMAIN_UNIT, roleSource: undefined })]);
        expect(report).toMatchObject({ totalViolations: 0, externalViolationCount: 0, legacyRoles: true });

        const withImports = buildReport([
            makeUnit({
                ...DOMAIN_UNIT,
                roleSource: undefined,
                classifiedDependencies: { SPRING: ["org.springframework.stereotype.Component"] },
            }),
        ]);
        expect(withImports.externalViolationCount).toBe(0);
        expect(formatViolationReportMarkdown(withImports)).toContain(
            "> Roles come from an older analysis. Re-run the analysis to apply the current rules.",
        );
    });
});

describe("report v2 summary, evidence and Markdown", () => {
    it("collects file, import evidence and shared-file warnings for edges", () => {
        const evidenceFor = (imports: string[], packageName = APPLICATION_UNIT.packageName) => {
            const offender = makeUnit({
                ...APPLICATION_UNIT,
                packageName,
                classDependencies: [ADAPTER_ID],
                classifiedDependencies: { INTERNAL: imports },
                filePath: "src/main/java/com/acme/orders/application/OrderService.java",
            });
            offender.classAnalysisInstance.classCount = 1;
            offender.classAnalysisInstance.interfaceCount = 1;
            return violationsOf(buildReport([offender, makeUnit(ADAPTER_UNIT)]))[0].evidence;
        };

        expect(
            evidenceFor([
                ADAPTER_ID,
                `${ADAPTER_ID}.today`,
                "com.acme.orders.infrastructure.utils.*",
                "com.acme.orders.infrastructure.*",
                `${ADAPTER_ID}Extra`,
            ]),
        ).toEqual({
            filePath: "src/main/java/com/acme/orders/application/OrderService.java",
            imports: ["com.acme.orders.infrastructure.utils.*", ADAPTER_ID, `${ADAPTER_ID}.today`],
            sharedFile: true,
        });
        expect(evidenceFor([]).imports).toEqual([]);
    });

    it("computes severity totals, repeated targets, coverage and ordering", () => {
        const pureUtility = makeUnit({ ...ADAPTER_UNIT, domainPure: true });
        const report = buildReport([
            pureUtility,
            // Only LOW: sorted last
            makeUnit({ ...APPLICATION_UNIT, name: "AlphaService", classDependencies: [ADAPTER_ID] }),
            // One HIGH and one LOW: sorted first by maximum severity
            makeUnit({
                ...APPLICATION_UNIT,
                name: "ZuluService",
                classDependencies: [ADAPTER_ID],
                classifiedDependencies: { EXTERNAL_KNOWN: ["com.stripe.Stripe"] },
            }),
            makeUnit({ ...DOMAIN_UNIT, name: "Money", roleSource: "PURITY" }),
            makeUnit({
                name: "Mystery",
                packageName: "com.acme.orders.misc",
                layerAnnotation: LayerAnnotation.OTHER,
                hexagonalRole: "UNKNOWN",
                roleSource: "NONE",
                classDependencies: [ADAPTER_ID],
            }),
            makeUnit({ name: "OrderServiceTest", layerAnnotation: LayerAnnotation.TESTING }),
        ]);

        expect(report).toMatchObject({
            schemaVersion: 2,
            totalViolations: 3,
            edgeViolationCount: 2,
            externalViolationCount: 1,
            summaryBySeverity: { HIGH: 1, MEDIUM: 0, LOW: 2 },
            topTargets: [{ qualifiedName: ADAPTER_ID, count: 2 }],
            coverage: {
                totalClasses: 5,
                byRole: { APPLICATION: 2, DOMAIN: 1, DRIVEN_ADAPTER: 1, UNKNOWN: 1 },
                unclassified: 1,
                domainByPurityOnly: 1,
            },
            legacyRoles: false,
        });
        expect(report.groups.map((g) => g.offender.name)).toEqual(["ZuluService", "AlphaService"]);
        expect(report.groups[0].violations.map((v) => v.severity)).toEqual(["HIGH", "LOW"]);

        const md = formatViolationReportMarkdown(report);
        expect(md).toContain("- **Severity:** 1 high, 0 medium, 2 low\n");
        expect(md).toContain(
            "- **Coverage:** 5 classes, 1 unclassified, 1 assumed Domain only because they use no framework\n",
        );
        expect(md).toContain(`## Most Repeated Targets\n- \`${ADAPTER_ID}\`: 2 violations\n`);
        expect(md).toContain("- Role reason: EXPLICIT_LAYER (application)\n");
        expect(md).toContain(
            "- [HIGH] Depends on `com.stripe.Stripe` (External · EXTERNAL) — `HEX_APPLICATION_USES_SDK` / `EXTERNAL_DEPENDENCY`: Hide the SDK behind an outbound port and call it only from an adapter.\n  - Evidence: imports `com.stripe.Stripe`\n",
        );
        expect(md).toContain("Unclassified classes are not evaluated.");
        expect(md).not.toContain("older analysis");
        // The utility edge has neither a file nor imports, so it has no evidence line
        expect(md.match(/- Evidence:/g)).toHaveLength(1);
    });

    it("orders groups by maximum severity before the number of violations", () => {
        const utilities = ["DateUtils", "TextUtils"].map((name) =>
            makeUnit({ ...ADAPTER_UNIT, name, domainPure: true }),
        );
        const report = buildReport([
            ...utilities,
            makeUnit({
                ...APPLICATION_UNIT,
                name: "AlphaService",
                classDependencies: utilities.map((u) => u.classInstance.qualifiedName!),
            }),
            makeUnit({
                ...APPLICATION_UNIT,
                name: "ZuluService",
                classifiedDependencies: { EXTERNAL_KNOWN: ["com.stripe.Stripe"] },
            }),
        ]);
        expect(report.groups.map((g) => [g.offender.name, g.violations.length])).toEqual([
            ["ZuluService", 1],
            ["AlphaService", 2],
        ]);
        expect(report.topTargets).toEqual([]);
    });

    it("lists at most ten repeated targets", () => {
        const adapters = Array.from({ length: 11 }, (_, i) => makeUnit({ ...ADAPTER_UNIT, name: `Client${i}` }));
        const classDependencies = adapters.map((u) => u.classInstance.qualifiedName!);
        const report = buildReport([
            ...adapters,
            makeUnit({ ...APPLICATION_UNIT, name: "AlphaService", classDependencies }),
            makeUnit({ ...APPLICATION_UNIT, name: "BetaService", classDependencies }),
        ]);
        expect(report.edgeViolationCount).toBe(22);
        expect(report.topTargets).toHaveLength(10);
    });

    it("limits coverage to the module filter", () => {
        const report = buildReport(
            [makeUnit(DOMAIN_UNIT), makeUnit({ ...DOMAIN_UNIT, packageName: "com.acme.billing.domain" })],
            { moduleScope: "orders" },
        );
        expect(report.coverage?.totalClasses).toBe(1);
    });

    it("formats the evidence line with file, imports and shared-file note", () => {
        const offender = makeUnit({
            ...DOMAIN_UNIT,
            filePath: "src/main/java/com/acme/Order.java",
            classifiedDependencies: { JAVA_STANDARD: ["jakarta.persistence.Id", "jakarta.persistence.Column"] },
        });
        offender.classAnalysisInstance.classCount = 2;
        expect(formatViolationReportMarkdown(buildReport([offender]))).toContain(
            "  - Evidence: `src/main/java/com/acme/Order.java`; imports `jakarta.persistence.Column`, `jakarta.persistence.Id` (the file declares several types)\n",
        );
    });
});
