import { describe, expect, it } from "vitest";
import { isAnalyzableFolderFile } from "./folderZipper";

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
});
