import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { extractFileInstance } from "./astExtractor.ts";
import { populateInternalDependencies, type TsPathConfig } from "./dependencyResolver.ts";
import type {
  FileInstance,
  PackageJsonFileInstance,
  ProjectLanguage,
  TsExtractionResult,
} from "./types.ts";

const IGNORED_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  "out",
  "target",
  ".git",
  ".next",
  ".nuxt",
  "coverage",
  ".turbo",
  ".cache",
  ".idea",
  ".vscode",
]);

const SUPPORTED_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

function walkSourceFiles(rootDir: string, currentDir: string, out: string[]): void {
  let entries;
  try {
    entries = readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) {
      continue;
    }
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        walkSourceFiles(rootDir, fullPath, out);
      }
    } else if (entry.isFile()) {
      const lower = entry.name.toLowerCase();
      if (lower.endsWith(".d.ts") || lower.endsWith(".min.js")) {
        continue;
      }
      const ext = path.extname(lower);
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        out.push(fullPath);
      }
    }
  }
}

function readPackageJson(projectRoot: string): PackageJsonFileInstance | undefined {
  const pkgPath = path.join(projectRoot, "package.json");
  if (!existsSync(pkgPath)) {
    return undefined;
  }
  try {
    const raw = JSON.parse(readFileSync(pkgPath, "utf-8")) as Record<string, unknown>;
    return {
      name: typeof raw.name === "string" ? raw.name : undefined,
      version: typeof raw.version === "string" ? raw.version : undefined,
      dependencies:
        raw.dependencies && typeof raw.dependencies === "object"
          ? (raw.dependencies as Record<string, string>)
          : {},
      devDependencies:
        raw.devDependencies && typeof raw.devDependencies === "object"
          ? (raw.devDependencies as Record<string, string>)
          : {},
    };
  } catch {
    return undefined;
  }
}

function readTsConfig(projectRoot: string): TsPathConfig | undefined {
  const tsConfigPath = path.join(projectRoot, "tsconfig.json");
  if (!existsSync(tsConfigPath)) {
    return undefined;
  }
  try {
    const rawText = readFileSync(tsConfigPath, "utf-8");
    const parsed = ts.parseConfigFileTextToJson(tsConfigPath, rawText);
    if (parsed.error || !parsed.config || typeof parsed.config !== "object") {
      return undefined;
    }
    const config = parsed.config as {
      compilerOptions?: { baseUrl?: string; paths?: Record<string, string[]> };
    };
    return {
      baseUrl: config.compilerOptions?.baseUrl,
      paths: config.compilerOptions?.paths,
    };
  } catch {
    return undefined;
  }
}

export function extractProject(projectRoot: string): TsExtractionResult {
  const resolvedRoot = path.resolve(projectRoot);
  if (!existsSync(resolvedRoot) || !statSync(resolvedRoot).isDirectory()) {
    throw new Error(`Project directory does not exist: ${resolvedRoot}`);
  }

  const packageJson = readPackageJson(resolvedRoot);
  const tsConfig = readTsConfig(resolvedRoot);
  const sourcePaths: string[] = [];
  walkSourceFiles(resolvedRoot, resolvedRoot, sourcePaths);

  const hasTsFiles =
    existsSync(path.join(resolvedRoot, "tsconfig.json")) ||
    sourcePaths.some((p) => {
      const ext = path.extname(p).toLowerCase();
      return ext === ".ts" || ext === ".tsx";
    });
  const language: ProjectLanguage = hasTsFiles ? "TYPESCRIPT" : "JAVASCRIPT";

  const files: FileInstance[] = [];
  for (const absPath of sourcePaths) {
    try {
      const relPath = path.relative(resolvedRoot, absPath).replace(/\\/g, "/");
      const content = readFileSync(absPath, "utf-8");
      const fileInstance = extractFileInstance(absPath, relPath, content);
      if (fileInstance.classes.length > 0) {
        files.push(fileInstance);
      }
    } catch {
      // Skip unreadable files without failing the entire extraction
    }
  }

  populateInternalDependencies(files, tsConfig);

  return {
    language,
    packageJson,
    files,
  };
}

function isRunningInSea(): boolean {
  try {
    if (typeof require !== "undefined") {
      const sea = require("node:sea") as { isSea?: () => boolean };
      return Boolean(sea?.isSea?.());
    }
  } catch {
    // Not in Node SEA
  }
  return false;
}

// CLI execution when invoked directly (Node script or Node SEA standalone binary)
const isMain =
  isRunningInSea() ||
  (typeof require !== "undefined" && typeof module !== "undefined"
    ? require.main === module
    : Boolean(process.argv[1]?.endsWith("cli.ts") || process.argv[1]?.endsWith("ts-extractor.cjs")));

if (isMain) {
  const targetDir = process.argv[2];
  if (!targetDir) {
    console.error("Usage: ts-extractor <projectRoot>");
    process.exit(1);
  }
  try {
    const result = extractProject(targetDir);
    process.stdout.write(JSON.stringify(result));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
