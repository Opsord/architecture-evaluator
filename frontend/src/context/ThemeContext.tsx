import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

// oxlint-disable-next-line react/only-export-components
export const THEME_STORAGE_KEY = "archev.theme";

interface ThemeContextValue {
    theme: ThemePreference;
    resolvedTheme: ResolvedTheme;
    setTheme: (theme: ThemePreference) => void;
    cycleTheme: () => void;
}

const DEFAULT_THEME_CONTEXT: ThemeContextValue = {
    theme: "light",
    resolvedTheme: "light",
    setTheme: () => {},
    cycleTheme: () => {},
};

const ThemeContext = createContext<ThemeContextValue>(DEFAULT_THEME_CONTEXT);

function isValidThemePreference(value: string | null): value is ThemePreference {
    return value === "light" || value === "dark" || value === "system";
}

function getSystemTheme(): ResolvedTheme {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return "light";
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readStoredTheme(): ThemePreference {
    if (typeof window === "undefined") {
        return "light";
    }
    try {
        const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (isValidThemePreference(raw)) {
            return raw;
        }
    } catch {
        // Ignore storage restrictions
    }
    return "light";
}

function applyThemeToDocument(resolved: ResolvedTheme): void {
    if (typeof document === "undefined") {
        return;
    }
    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.style.colorScheme = resolved;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [theme, setThemeState] = useState<ThemePreference>(() => readStoredTheme());
    const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

    const resolvedTheme: ResolvedTheme = theme === "system" ? systemTheme : theme;

    useEffect(() => {
        applyThemeToDocument(resolvedTheme);
    }, [resolvedTheme]);

    useEffect(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
            return;
        }
        const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
        const handleChange = (event: MediaQueryListEvent) => {
            setSystemTheme(event.matches ? "dark" : "light");
        };
        setSystemTheme(mediaQuery.matches ? "dark" : "light");

        if (typeof mediaQuery.addEventListener === "function") {
            mediaQuery.addEventListener("change", handleChange);
            return () => mediaQuery.removeEventListener("change", handleChange);
        }
        mediaQuery.addListener(handleChange);
        return () => mediaQuery.removeListener(handleChange);
    }, []);

    const setTheme = useCallback((next: ThemePreference) => {
        setThemeState(next);
        try {
            window.localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
            // Ignore storage restrictions
        }
    }, []);

    const cycleTheme = useCallback(() => {
        setThemeState((prev) => {
            const next: ThemePreference =
                prev === "light" ? "dark" : prev === "dark" ? "system" : "light";
            try {
                window.localStorage.setItem(THEME_STORAGE_KEY, next);
            } catch {
                // Ignore storage restrictions
            }
            return next;
        });
    }, []);

    const value = useMemo<ThemeContextValue>(
        () => ({ theme, resolvedTheme, setTheme, cycleTheme }),
        [theme, resolvedTheme, setTheme, cycleTheme],
    );

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

// oxlint-disable-next-line react/only-export-components
export function useTheme(): ThemeContextValue {
    return useContext(ThemeContext);
}
