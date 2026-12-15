import { zipSync } from "fflate";

const IGNORED_SEGMENTS = new Set([
    "node_modules",
    "target",
    "dist",
    "build",
    "out",
    "coverage",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
    ".idea",
    ".vscode",
]);

const ALLOWED_MANIFESTS = new Set(["pom.xml", "package.json", "tsconfig.json"]);

const ALLOWED_EXTENSIONS = [
    ".java",
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
];

const MAX_SINGLE_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 140 * 1024 * 1024;

function isGitMetadataFile(normalizedPath: string): boolean {
    return (
        normalizedPath.endsWith("/.git/HEAD") ||
        normalizedPath === ".git/HEAD" ||
        normalizedPath.endsWith("/.git/config") ||
        normalizedPath === ".git/config" ||
        normalizedPath.endsWith("/.git/packed-refs") ||
        normalizedPath === ".git/packed-refs" ||
        normalizedPath.includes("/.git/refs/heads/") ||
        normalizedPath.startsWith(".git/refs/heads/")
    );
}

export function isAnalyzableFolderFile(relativePath: string): boolean {
    const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
    if (!normalized) return false;

    if (isGitMetadataFile(normalized)) {
        return true;
    }

    const segments = normalized.split("/");
    for (let i = 0; i < segments.length - 1; i++) {
        const seg = segments[i];
        if (IGNORED_SEGMENTS.has(seg) || seg === ".git") {
            return false;
        }
    }

    const fileName = segments[segments.length - 1] ?? "";
    const lower = fileName.toLowerCase();

    if (
        ALLOWED_MANIFESTS.has(fileName) ||
        fileName.startsWith("build.gradle") ||
        fileName.startsWith("settings.gradle")
    ) {
        return true;
    }

    if (lower.endsWith(".d.ts") || lower.endsWith(".min.js")) {
        return false;
    }

    return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export interface FilteredFolderSelection {
    folderName: string;
    analyzableFiles: File[];
    totalScanned: number;
}

export function filterFolderFiles(fileList: FileList | File[]): FilteredFolderSelection {
    const allFiles = Array.from(fileList);
    let folderName = "project";
    if (allFiles.length > 0) {
        const firstRel = (allFiles[0] as File & { webkitRelativePath?: string }).webkitRelativePath || allFiles[0].name;
        const firstSeg = firstRel.replace(/\\/g, "/").split("/")[0];
        if (firstSeg) {
            folderName = firstSeg;
        }
    }

    const analyzableFiles = allFiles.filter((file) => {
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        return file.size <= MAX_SINGLE_FILE_BYTES && isAnalyzableFolderFile(rel);
    });

    return {
        folderName,
        analyzableFiles,
        totalScanned: allFiles.length,
    };
}

export async function zipFolderFiles(
    folderName: string,
    analyzableFiles: File[],
): Promise<File> {
    if (analyzableFiles.length === 0) {
        throw new Error("No analyzable Java, TypeScript, or JavaScript files were found in this folder.");
    }

    const entries: Record<string, Uint8Array> = {};
    let totalBytes = 0;

    for (const file of analyzableFiles) {
        const rel = ((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name)
            .replace(/\\/g, "/")
            .replace(/^\/+/, "");
        const buffer = new Uint8Array(await file.arrayBuffer());
        totalBytes += buffer.byteLength;
        if (totalBytes > MAX_TOTAL_BYTES) {
            throw new Error("Selected folder exceeds the 140 MB browser packaging limit. Try the Desktop app for very large repositories.");
        }
        entries[rel] = buffer;
    }

    const zipped = zipSync(entries, { level: 6 });
    const safeName = folderName.replace(/[^a-zA-Z0-9._-]/g, "_") || "project";
    const zipBytes = new Uint8Array(zipped.byteLength);
    zipBytes.set(zipped);
    return new File([zipBytes.buffer], `${safeName}.zip`, { type: "application/zip" });
}
