import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_STORAGE_KEY, ThemeProvider, useTheme } from "./ThemeContext";

function ThemeProbe() {
    const { theme, resolvedTheme, setTheme, cycleTheme } = useTheme();
    return (
        <div>
            <span data-testid="pref">{theme}</span>
            <span data-testid="resolved">{resolvedTheme}</span>
            <button type="button" onClick={() => setTheme("dark")}>
                Set Dark
            </button>
            <button type="button" onClick={() => setTheme("system")}>
                Set System
            </button>
            <button type="button" onClick={cycleTheme}>
                Cycle
            </button>
        </div>
    );
}

describe("ThemeContext", () => {
    beforeEach(() => {
        window.localStorage.clear();
        document.documentElement.classList.remove("dark");
        document.documentElement.style.colorScheme = "";
    });

    it("defaults to light blueprint and persists changes to localStorage and documentElement", () => {
        render(
            <ThemeProvider>
                <ThemeProbe />
            </ThemeProvider>,
        );

        expect(screen.getByTestId("pref")).toHaveTextContent("light");
        expect(screen.getByTestId("resolved")).toHaveTextContent("light");
        expect(document.documentElement.classList.contains("dark")).toBe(false);

        fireEvent.click(screen.getByRole("button", { name: "Set Dark" }));
        expect(screen.getByTestId("pref")).toHaveTextContent("dark");
        expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
        expect(document.documentElement.classList.contains("dark")).toBe(true);
        expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    });

    it("resolves system theme from matchMedia and cycles light -> dark -> system -> light", () => {
        const listeners: Array<(e: MediaQueryListEvent) => void> = [];
        let matches = true;

        vi.stubGlobal(
            "matchMedia",
            vi.fn().mockImplementation(() => ({
                get matches() {
                    return matches;
                },
                addEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) =>
                    listeners.push(cb),
                removeEventListener: vi.fn(),
            })),
        );

        render(
            <ThemeProvider>
                <ThemeProbe />
            </ThemeProvider>,
        );

        fireEvent.click(screen.getByRole("button", { name: "Set System" }));
        expect(screen.getByTestId("pref")).toHaveTextContent("system");
        expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
        expect(document.documentElement.classList.contains("dark")).toBe(true);

        fireEvent.click(screen.getByRole("button", { name: "Cycle" }));
        expect(screen.getByTestId("pref")).toHaveTextContent("light");
        expect(screen.getByTestId("resolved")).toHaveTextContent("light");
        expect(document.documentElement.classList.contains("dark")).toBe(false);

        vi.unstubAllGlobals();
    });
});
