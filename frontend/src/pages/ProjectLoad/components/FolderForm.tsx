import { useRef, useState } from "react";
import * as React from "react";
import { FiFolder } from "react-icons/fi";
import { analyzeLocalProject, analyzeProjectUpload } from "../../../services/api";
import { isDesktopRuntime, pickLocalProjectFolder } from "../../../services/desktopRuntime";
import { filterFolderFiles, zipFolderFiles } from "../../../services/folderZipper";
import type { FilteredFolderSelection } from "../../../services/folderZipper";
import { useProjectAnalysis } from "../../../hooks/useProjectAnalysis";

interface FolderFormProps {
    onLoadingChange?: (isLoading: boolean) => void;
}

export default function FolderForm({ onLoadingChange }: FolderFormProps) {
    const isDesktop = isDesktopRuntime();
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [desktopPath, setDesktopPath] = useState<string | null>(null);
    const [webSelection, setWebSelection] = useState<FilteredFolderSelection | null>(null);
    const [isPacking, setIsPacking] = useState(false);

    const { isLoading, errorMessage, setErrorMessage, clearError, runAnalysis } =
        useProjectAnalysis({ onLoadingChange });

    const busy = isLoading || isPacking;

    const handleDesktopPick = async () => {
        clearError();
        try {
            const picked = await pickLocalProjectFolder();
            if (picked) {
                setDesktopPath(picked);
            }
        } catch (err: unknown) {
            setErrorMessage(
                err instanceof Error ? err.message : "Could not open the folder selector.",
            );
        }
    };

    const handleWebFolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        clearError();
        const files = e.target.files;
        if (!files || files.length === 0) {
            setWebSelection(null);
            return;
        }
        const filtered = filterFolderFiles(files);
        if (filtered.analyzableFiles.length === 0) {
            setWebSelection(null);
            setErrorMessage(
                "No analyzable Java, TypeScript, or JavaScript files were found in that folder.",
            );
            return;
        }
        setWebSelection(filtered);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isDesktop) {
            if (!desktopPath) return;
            await runAnalysis((signal) => analyzeLocalProject(desktopPath, signal));
            return;
        }

        if (!webSelection) return;
        setIsPacking(true);
        clearError();
        try {
            const zipFile = await zipFolderFiles(
                webSelection.folderName,
                webSelection.analyzableFiles,
            );
            setIsPacking(false);
            await runAnalysis((signal) => analyzeProjectUpload(zipFile, signal));
        } catch (err: unknown) {
            setIsPacking(false);
            setErrorMessage(
                err instanceof Error ? err.message : "Failed to prepare folder for analysis.",
            );
        }
    };

    const canSubmit = isDesktop ? Boolean(desktopPath) : Boolean(webSelection);

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div>
                <label className="block text-base font-semibold text-primary-dark mb-2">
                    Local project folder
                </label>

                {isDesktop ? (
                    <div className="space-y-2.5">
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDesktopPick()}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-bright-turquoise-400 bg-bright-turquoise-50/50 text-swamp-900 text-sm font-semibold hover:bg-bright-turquoise-100/70 transition-colors cursor-pointer disabled:opacity-60"
                        >
                            <FiFolder className="w-4 h-4 text-primary-dark" aria-hidden={true} />
                            <span>{desktopPath ? "Change folder..." : "Choose project folder..."}</span>
                        </button>
                        {desktopPath && (
                            <p
                                title={desktopPath}
                                className="font-mono text-xs text-swamp-800 bg-swamp-50 border border-swamp-200 rounded-lg px-3 py-2 truncate"
                            >
                                {desktopPath}
                            </p>
                        )}
                        <p className="text-xs text-swamp-700">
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
                            className="block w-full text-sm text-swamp-800 rounded-lg border border-gray-border/80 bg-white p-1.5
                                file:mr-4 file:py-2.5 file:px-5
                                file:rounded-md file:border-0
                                file:text-sm file:font-semibold
                                file:bg-bright-turquoise-100 file:text-swamp-800
                                file:cursor-pointer hover:file:bg-bright-turquoise-200
                                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary
                                disabled:opacity-60"
                        />
                        {webSelection ? (
                            <p className="font-mono text-xs text-swamp-800 bg-swamp-50 border border-swamp-200 rounded-lg px-3 py-2">
                                {webSelection.folderName} · {webSelection.analyzableFiles.length} source files ready
                            </p>
                        ) : (
                            <p className="text-xs text-swamp-700">
                                Selects an uncompressed folder; node_modules, target, and dist are skipped automatically.
                            </p>
                        )}
                    </div>
                )}
            </div>

            {errorMessage && (
                <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                    {errorMessage}
                </div>
            )}

            <button
                type="submit"
                disabled={!canSubmit || busy}
                className={`w-full py-3.5 text-lg rounded-xl font-bold transition-all duration-200 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                    !canSubmit || busy
                        ? "bg-gray-400 cursor-not-allowed"
                        : "bg-gradient-to-r from-primary to-bright-turquoise-400 cursor-pointer shadow-lg hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0"
                }`}
            >
                {isPacking ? "Preparing folder..." : isLoading ? "Analyzing..." : "Analyze folder"}
            </button>
        </form>
    );
}
