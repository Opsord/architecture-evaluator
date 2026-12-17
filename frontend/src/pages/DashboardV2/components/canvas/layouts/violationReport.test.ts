import { describe, expect, it } from "vitest";
import { makeProjectDTO, makeUnit } from "../../../../../test/fixtures.ts";
import { LayerAnnotation } from "../../../../../types/class/LayerAnnotation.ts";
import type { CompUnitVisual } from "../CompUnitsScene.tsx";
import type { CubeLayerInfo, CubeRingInfo, DependencyEdge } from "./types.ts";
import {
    buildViolationExportFilename,
    buildViolationReport,
    formatViolationReportJson,
    formatViolationReportMarkdown,
} from "./violationReport.ts";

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
        expect(parsedJson.schemaVersion).toBe(1);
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
