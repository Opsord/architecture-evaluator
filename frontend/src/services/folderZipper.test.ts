import { describe, expect, it, vi } from "vitest";
import { isAnalyzableFolderFile, zipFolderFiles } from "./folderZipper";

function makeFolderFile(relativePath: string, content = "export const x = 1;"): File {
    const name = relativePath.split("/").pop() ?? "file.ts";
    const file = new File([content], name, { type: "text/plain" });
    Object.defineProperty(file, "webkitRelativePath", {
        value: relativePath,
        configurable: true,
    });
    return file;
}

describe("folderZipper", () => {
    it("accepts Java, TS/JS sources, manifests, and lightweight Git metadata", () => {
        expect(isAnalyzableFolderFile("my-app/pom.xml")).toBe(true);
        expect(isAnalyzableFolderFile("my-app/package.json")).toBe(true);
        expect(isAnalyzableFolderFile("my-app/tsconfig.json")).toBe(true);
        expect(isAnalyzableFolderFile("my-app/src/App.tsx")).toBe(true);
        expect(isAnalyzableFolderFile("my-app/backend/src/Main.java")).toBe(true);
        expect(isAnalyzableFolderFile("my-app/.git/HEAD")).toBe(true);
        expect(isAnalyzableFolderFile("my-app/.git/config")).toBe(true);
        expect(isAnalyzableFolderFile("my-app/.git/refs/heads/main")).toBe(true);
    });

    it("excludes node_modules, build outputs, type definitions, and .git objects", () => {
        expect(isAnalyzableFolderFile("my-app/node_modules/react/index.js")).toBe(false);
        expect(isAnalyzableFolderFile("my-app/dist/bundle.js")).toBe(false);
        expect(isAnalyzableFolderFile("my-app/backend/target/Main.java")).toBe(false);
        expect(isAnalyzableFolderFile("my-app/src/types.d.ts")).toBe(false);
        expect(isAnalyzableFolderFile("my-app/.git/objects/ab/123456")).toBe(false);
    });

    it("skips unreadable .git metadata files and completes packaging", async () => {
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
        const sourceFile = makeFolderFile("my-app/src/App.tsx", "export default function App() {}");
        const gitHead = makeFolderFile("my-app/.git/HEAD", "ref: refs/heads/main");
        gitHead.arrayBuffer = vi.fn().mockRejectedValue(
            new DOMException(
                "A requested file or directory could not be found at the time an operation was processed.",
                "NotFoundError",
            ),
        );

        const onProgress = vi.fn();
        const archive = await zipFolderFiles("my-app", [sourceFile, gitHead], { onProgress });

        expect(archive.name).toBe("my-app.zip");
        expect(archive.size).toBeGreaterThan(0);
        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(onProgress).toHaveBeenLastCalledWith(2, 2);

        warnSpy.mockRestore();
    });

    it("includes the relative file path when a source file cannot be read", async () => {
        const brokenSource = makeFolderFile("my-app/src/Broken.ts");
        brokenSource.arrayBuffer = vi.fn().mockRejectedValue(
            new DOMException(
                "A requested file or directory could not be found at the time an operation was processed.",
                "NotFoundError",
            ),
        );

        await expect(zipFolderFiles("my-app", [brokenSource])).rejects.toThrow(
            /Could not read "my-app\/src\/Broken\.ts"/,
        );
    });

    it("aborts packaging when signal is already aborted", async () => {
        const controller = new AbortController();
        controller.abort();

        await expect(
            zipFolderFiles("my-app", [makeFolderFile("my-app/src/App.tsx")], {
                signal: controller.signal,
            }),
        ).rejects.toMatchObject({ name: "AbortError" });
    });
});
