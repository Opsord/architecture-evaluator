import { useRef, useState } from "react";
import * as React from "react";
import { FiFolder } from "react-icons/fi";
import { useAnalysisContext } from "../../../context/AnalysisContext";
import { isDesktopRuntime, pickLocalProjectFolder } from "../../../services/desktopRuntime";
import { filterFolderFiles } from "../../../services/folderZipper";
import type { FilteredFolderSelection } from "../../../services/folderZipper";

export default function FolderForm() {
    const isDesktop = isDesktopRuntime();
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [desktopPath, setDesktopPath] = useState<string | null>(null);
    const [webSelection, setWebSelection] = useState<FilteredFolderSelection | null>(null);
    const [localError, setLocalError] = useState<string | null>(null);

    const {
        isRunning: busy,
        errorMessage: apiError,
        clearError,
        startDesktopFolderAnalysis,
        startWebFolderAnalysis,
    } = useAnalysisContext();

    const errorMessage = localError ?? apiError;

    const handleDesktopPick = async () => {
        setLocalError(null);
        clearError();
        try {
            const picked = await pickLocalProjectFolder();
            if (picked) {
                setDesktopPath(picked);
            }
        } catch (err: unknown) {
            setLocalError(
                err instanceof Error ? err.message : "Could not open the folder selector.",
            );
        }
    };

    const handleWebFolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setLocalError(null);
        clearError();
        const files = e.target.files;
        if (!files || files.length === 0) {
            setWebSelection(null);
            return;
        }
        const filtered = filterFolderFiles(files);
        if (filtered.analyzableFiles.length === 0) {
            setWebSelection(null);
            setLocalError(
                "No analyzable Java, TypeScript, or JavaScript files were found in that folder.",
            );
            return;
        }
        setWebSelection(filtered);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLocalError(null);
        clearError();
        if (isDesktop) {
            if (!desktopPath) return;
            await startDesktopFolderAnalysis(desktopPath);
            return;
        }

        if (!webSelection) return;
        await startWebFolderAnalysis(webSelection);
    };

    const canSubmit = isDesktop ? Boolean(desktopPath) : Boolean(webSelection);

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div>
                <label className="block text-base font-semibold text-primary-dark dark:text-bright-turquoise-400 mb-2">
                    Local project folder
                </label>

                {isDesktop ? (
                    <div className="space-y-2.5">
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDesktopPick()}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-bright-turquoise-400 dark:border-bright-turquoise-600 bg-bright-turquoise-50/50 dark:bg-bright-turquoise-950/40 text-swamp-900 dark:text-swamp-100 text-sm font-semibold hover:bg-bright-turquoise-100/70 dark:hover:bg-bright-turquoise-950/80 transition-colors cursor-pointer disabled:opacity-60"
                        >
                            <FiFolder className="w-4 h-4 text-primary-dark dark:text-bright-turquoise-400" aria-hidden={true} />
                            <span>{desktopPath ? "Change folder..." : "Choose project folder..."}</span>
                        </button>
                        {desktopPath && (
                            <p
                                title={desktopPath}
                                className="font-mono text-xs text-swamp-800 dark:text-swamp-100 bg-swamp-50 dark:bg-swamp-900 border border-swamp-200 dark:border-swamp-700 rounded-lg px-3 py-2 truncate"
                            >
                                {desktopPath}
                            </p>
                        )}
                        <p className="text-xs text-swamp-700 dark:text-swamp-300">
                            Analyzes directly from disk without compressing — ignores node_modules and build outputs.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        <input
                            ref={inputRef}
                            id="project-folder-input"
                            type="file"
                            // @ts-expect-error webkitdirectory is supported in Chromium/Firefox/Safari
                            webkitdirectory=""
                            directory=""
                            multiple
                            disabled={busy}
                            onChange={handleWebFolderChange}
                            className="block w-full text-sm text-swamp-800 dark:text-swamp-100 rounded-lg border border-gray-border/80 dark:border-swamp-700 bg-white dark:bg-swamp-900 p-1.5
                                file:mr-4 file:py-2.5 file:px-5
                                file:rounded-md file:border-0
                                file:text-sm file:font-semibold
                                file:bg-bright-turquoise-100 dark:file:bg-bright-turquoise-950 file:text-swamp-800 dark:file:text-bright-turquoise-200
                                file:cursor-pointer hover:file:bg-bright-turquoise-200 dark:hover:file:bg-bright-turquoise-900
                                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary
                                disabled:opacity-60"
                        />
                        {webSelection ? (
                            <p className="font-mono text-xs text-swamp-800 dark:text-swamp-100 bg-swamp-50 dark:bg-swamp-900 border border-swamp-200 dark:border-swamp-700 rounded-lg px-3 py-2">
                                {webSelection.folderName} · {webSelection.analyzableFiles.length} source files ready
                            </p>
                        ) : (
                            <p className="text-xs text-swamp-700 dark:text-swamp-300">
                                Selects an uncompressed folder; node_modules, target, and dist are skipped automatically.
                            </p>
                        )}
                    </div>
                )}
            </div>

            {errorMessage && (
                <div
                    role="alert"
                    className="rounded-lg border border-red-200 dark:border-rose-800 bg-red-50 dark:bg-rose-950/60 px-4 py-3 text-sm text-red-700 dark:text-rose-200"
                >
                    {errorMessage}
                </div>
            )}

            <button
                type="submit"
                disabled={!canSubmit || busy}
                className={`w-full py-3 text-sm rounded-xl font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-swamp-950 ${
                    !canSubmit || busy
                        ? "bg-swamp-200/80 dark:bg-swamp-800 text-swamp-500 dark:text-swamp-400 cursor-not-allowed"
                        : "bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 shadow-xs cursor-pointer"
                }`}
            >
                {busy ? "Analyzing..." : "Analyze folder"}
            </button>
        </form>
    );
}
