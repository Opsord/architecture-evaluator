import { useEffect, useState } from "react";

/**
 * Triggers a single re-render once web fonts finish loading so 2D canvas textures
 * rendered inside Three.js repaint with the loaded font instead of a fallback.
 */
export function useFontsReady(): number {
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        if (typeof document === "undefined" || !("fonts" in document) || !document.fonts?.ready) {
            return;
        }
        let cancelled = false;
        void document.fonts.ready.then(() => {
            if (!cancelled) {
                setRevision((prev) => prev + 1);
            }
        });
        return () => {
            cancelled = true;
        };
    }, []);

    return revision;
}
