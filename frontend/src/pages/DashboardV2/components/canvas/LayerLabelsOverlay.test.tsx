import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LayerLabelsOverlay from "./LayerLabelsOverlay.tsx";
import type { ViolationReport } from "./layouts/index.ts";

const SAMPLE_REPORT: ViolationReport = {
    schemaVersion: 1,
    generatedAt: "2026-01-01T00:00:00.000Z",
    projectName: "Acme Shop",
    architecture: "hexagonal",
    moduleScope: null,
    totalViolations: 2,
    offenderCount: 1,
    summaryByRule: [
        { ruleId: "HEX_DOMAIN_TO_ADAPTER", title: "Domain depends on Adapter", count: 2 },
    ],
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
                    edgeKey: "e2",
                    ruleId: "HEX_DOMAIN_TO_ADAPTER",
                    ruleTitle: "Domain depends on Adapter",
                    remediationHint: "Define an outbound port interface.",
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
                violationCount={2}
                violationReport={SAMPLE_REPORT}
                onSelectViolationClass={onSelectViolationClass}
            />,
        );

        // Open Layers first, then open Violations (mutually exclusive)
        await user.click(screen.getByRole("button", { name: /Layers/i }));
        expect(screen.getByRole("list", { name: "Scene layers" })).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /2 architectural violations/i }));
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
                violationCount={2}
                violationReport={SAMPLE_REPORT}
            />,
        );

        await user.click(screen.getByRole("button", { name: /2 architectural violations/i }));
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
                violationCount={2}
                violationReport={SAMPLE_REPORT}
            />,
        );

        await user.click(screen.getByRole("button", { name: /2 architectural violations/i }));
        await user.click(screen.getByRole("button", { name: /Copy Markdown/i }));
        expect(await screen.findByText("Copy failed")).toBeInTheDocument();

        fireEvent.keyDown(window, { key: "Escape" });
        expect(screen.queryByRole("region", { name: "Architectural violations" })).not.toBeInTheDocument();
        expect(bubbleEscapeSpy).not.toHaveBeenCalled();

        window.removeEventListener("keydown", bubbleEscapeSpy);
    });
});
