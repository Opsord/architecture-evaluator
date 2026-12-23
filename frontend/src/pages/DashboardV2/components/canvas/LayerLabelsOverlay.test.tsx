import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LayerLabelsOverlay from "./LayerLabelsOverlay.tsx";
import type { ViolationReport } from "./layouts/index.ts";

const SAMPLE_REPORT: ViolationReport = {
    schemaVersion: 2,
    generatedAt: "2026-01-01T00:00:00.000Z",
    projectName: "Acme Shop",
    architecture: "hexagonal",
    moduleScope: null,
    totalViolations: 3,
    edgeViolationCount: 2,
    externalViolationCount: 1,
    offenderCount: 1,
    summaryByRule: [
        { ruleId: "HEX_DOMAIN_TO_ADAPTER", title: "Domain depends on Adapter", count: 2 },
        { ruleId: "HEX_DOMAIN_USES_FRAMEWORK", title: "Domain uses a framework or SDK", count: 1 },
    ],
    summaryBySeverity: { HIGH: 2, MEDIUM: 0, LOW: 1 },
    topTargets: [],
    coverage: { totalClasses: 5, byRole: { DOMAIN: 1, UNKNOWN: 4 }, unclassified: 4, domainByPurityOnly: 0 },
    legacyRoles: true,
    groups: [
        {
            offender: {
                id: "com.acme.domain.Order",
                name: "Order",
                qualifiedName: "com.acme.domain.Order",
                packageName: "com.acme.domain",
                zone: "Domain",
                role: "DOMAIN",
            },
            violations: [
                {
                    edgeKey: "e1",
                    ruleId: "HEX_DOMAIN_TO_ADAPTER",
                    ruleTitle: "Domain depends on Adapter",
                    remediationHint: "Define an outbound port interface.",
                    severity: "HIGH",
                    kind: "PERSISTENCE_LEAK",
                    evidence: { imports: ["com.acme.infra.JpaOrderRepo"], sharedFile: false },
                    dependsOn: {
                        id: "com.acme.infra.JpaOrderRepo",
                        name: "JpaOrderRepo",
                        qualifiedName: "com.acme.infra.JpaOrderRepo",
                        packageName: "com.acme.infra",
                        zone: "Adapters",
                        role: "DRIVEN_ADAPTER",
                    },
                },
                {
                    edgeKey: "external:com.acme.domain.Order:HEX_DOMAIN_USES_FRAMEWORK",
                    ruleId: "HEX_DOMAIN_USES_FRAMEWORK",
                    ruleTitle: "Domain uses a framework or SDK",
                    remediationHint: "Keep Domain free of frameworks.",
                    severity: "HIGH",
                    kind: "EXTERNAL_DEPENDENCY",
                    evidence: { imports: ["org.springframework.stereotype.Component"], sharedFile: false },
                    dependsOn: {
                        id: "external:org.springframework.stereotype.Component",
                        name: "Component",
                        qualifiedName: "org.springframework.stereotype.Component",
                        packageName: "org.springframework.stereotype",
                        zone: "External",
                        role: "EXTERNAL",
                    },
                },
                {
                    edgeKey: "e2",
                    ruleId: "HEX_DOMAIN_TO_ADAPTER",
                    ruleTitle: "Domain depends on Adapter",
                    remediationHint: "Define an outbound port interface.",
                    severity: "LOW",
                    kind: "MISPLACED_TYPE",
                    evidence: { imports: [], sharedFile: false },
                    dependsOn: {
                        id: "com.acme.infra.StripeClient",
                        name: "StripeClient",
                        qualifiedName: "com.acme.infra.StripeClient",
                        packageName: "com.acme.infra",
                        zone: "Adapters",
                        role: "DRIVEN_ADAPTER",
                    },
                },
            ],
        },
    ],
};

describe("LayerLabelsOverlay", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it("renders non-interactive emerald badge when violationCount is 0", () => {
        render(
            <LayerLabelsOverlay
                items={[{ key: "ring-0", label: "Domain", color: "#14b8a6" }]}
                violationCount={0}
            />,
        );

        expect(screen.getByText("0 violations")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /violations/i })).not.toBeInTheDocument();
    });

    it("opens violations dropdown, selects offending class on click, and copies Markdown", async () => {
        const user = userEvent.setup();
        const onSelectViolationClass = vi.fn();
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", {
            value: { writeText },
            configurable: true,
        });

        render(
            <LayerLabelsOverlay
                items={[{ key: "ring-0", label: "Domain", color: "#14b8a6" }]}
                violationCount={3}
                violationReport={SAMPLE_REPORT}
                onSelectViolationClass={onSelectViolationClass}
            />,
        );

        // Open Layers first, then open Violations (mutually exclusive)
        await user.click(screen.getByRole("button", { name: /Layers/i }));
        expect(screen.getByRole("list", { name: "Scene layers" })).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /3 architectural violations/i }));
        expect(screen.queryByRole("list", { name: "Scene layers" })).not.toBeInTheDocument();
        expect(screen.getByRole("region", { name: "Architectural violations" })).toBeInTheDocument();

        // Click offending class selects it
        await user.click(screen.getByRole("button", { name: /Order/i }));
        expect(onSelectViolationClass).toHaveBeenCalledWith("com.acme.domain.Order");

        // Copy Markdown
        await user.click(screen.getByRole("button", { name: /Copy Markdown/i }));
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(writeText.mock.calls[0][0]).toContain("# Architectural Violations Report (Hexagonal Architecture)");
        expect(screen.getByText("Copied!")).toBeInTheDocument();
    });

    it("shows severities, the external breakdown, unclassified classes and the legacy warning", async () => {
        const user = userEvent.setup();
        render(<LayerLabelsOverlay items={[]} violationCount={3} violationReport={SAMPLE_REPORT} />);

        await user.click(screen.getByRole("button", { name: /3 architectural violations/i }));

        expect(screen.getByText("2 between classes, 1 external")).toBeInTheDocument();
        expect(screen.getByText("4 unclassified classes")).toBeInTheDocument();
        expect(screen.getByText(/Roles come from an older analysis/)).toBeInTheDocument();
        expect(screen.getAllByText("HIGH")).toHaveLength(2);
        expect(screen.getAllByText("LOW")).toHaveLength(1);
        expect(screen.getByText("Component")).toBeInTheDocument();
        expect(screen.getByText("(External)")).toBeInTheDocument();
    });

    it("keeps the reliability notices visible when there are no violations", () => {
        const cleanReport: ViolationReport = {
            ...SAMPLE_REPORT,
            totalViolations: 0,
            edgeViolationCount: 0,
            externalViolationCount: 0,
            offenderCount: 0,
            summaryByRule: [],
            summaryBySeverity: { HIGH: 0, MEDIUM: 0, LOW: 0 },
            groups: [],
        };
        const { rerender } = render(
            <LayerLabelsOverlay items={[]} violationCount={0} violationReport={cleanReport} />,
        );
        expect(screen.getByText("0 violations")).toBeInTheDocument();
        expect(screen.getByText("4 unclassified classes")).toBeInTheDocument();
        expect(screen.getByText(/Roles come from an older analysis/)).toBeInTheDocument();

        rerender(
            <LayerLabelsOverlay
                items={[]}
                violationCount={0}
                violationReport={{ ...cleanReport, coverage: undefined, legacyRoles: false }}
            />,
        );
        expect(screen.queryByText(/unclassified/)).not.toBeInTheDocument();
        expect(screen.queryByText(/older analysis/)).not.toBeInTheDocument();
    });

    it("triggers .md and .json file downloads with deferred blob URL revocation", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        const createObjectURL = vi.fn().mockReturnValue("blob:mock-url");
        const revokeObjectURL = vi.fn();
        Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
        Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true });
        const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

        render(
            <LayerLabelsOverlay
                items={[]}
                violationCount={3}
                violationReport={SAMPLE_REPORT}
            />,
        );

        await user.click(screen.getByRole("button", { name: /3 architectural violations/i }));
        await user.click(screen.getByRole("button", { name: /\.md/i }));
        await user.click(screen.getByRole("button", { name: /\.json/i }));

        expect(createObjectURL).toHaveBeenCalledTimes(2);
        expect(clickSpy).toHaveBeenCalledTimes(2);
        expect(revokeObjectURL).toHaveBeenCalledTimes(0);

        vi.advanceTimersByTime(1000);
        expect(revokeObjectURL).toHaveBeenCalledTimes(2);
        vi.useRealTimers();
    });

    it("closes dropdown on Escape without propagating to window listeners and shows Copy failed on error", async () => {
        const user = userEvent.setup();
        const bubbleEscapeSpy = vi.fn();
        window.addEventListener("keydown", bubbleEscapeSpy);

        Object.defineProperty(navigator, "clipboard", {
            value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
            configurable: true,
        });
        Object.defineProperty(document, "execCommand", {
            value: vi.fn().mockReturnValue(false),
            configurable: true,
        });

        render(
            <LayerLabelsOverlay
                items={[]}
                violationCount={3}
                violationReport={SAMPLE_REPORT}
            />,
        );

        await user.click(screen.getByRole("button", { name: /3 architectural violations/i }));
        await user.click(screen.getByRole("button", { name: /Copy Markdown/i }));
        expect(await screen.findByText("Copy failed")).toBeInTheDocument();

        fireEvent.keyDown(window, { key: "Escape" });
        expect(screen.queryByRole("region", { name: "Architectural violations" })).not.toBeInTheDocument();
        expect(bubbleEscapeSpy).not.toHaveBeenCalled();

        window.removeEventListener("keydown", bubbleEscapeSpy);
    });
});
