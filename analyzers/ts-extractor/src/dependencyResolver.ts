import path from "node:path";
import type { FileInstance } from "./types.ts";

export interface TsPathConfig {
  baseUrl?: string;
  paths?: Record<string, string[]>;
}

const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];

function normalizePosix(p: string): string {
  return path.posix.normalize(p.replace(/\\/g, "/")).replace(/^\.\//, "");
}

function tryMatchFile(
  candidateBase: string,
  fileMap: Map<string, FileInstance>
): FileInstance | undefined {
  const normalized = normalizePosix(candidateBase);
  if (fileMap.has(normalized)) {
    return fileMap.get(normalized);
  }
  // Strip .js/.jsx/.mjs/.cjs extension for ESM TypeScript imports (e.g. import './foo.js' -> './foo.ts')
  const stripped = normalized.replace(/\.(js|jsx|mjs|cjs)$/, "");
  for (const ext of SOURCE_EXTENSIONS) {
    const withExt = `${stripped}${ext}`;
    if (fileMap.has(withExt)) {
      return fileMap.get(withExt);
    }
  }
  // Barrel files (index.ts, index.tsx, index.js...)
  const trimmedBase = normalized.replace(/\/+$/, "");
  for (const ext of SOURCE_EXTENSIONS) {
    const indexCandidate =
      !trimmedBase || trimmedBase === "."
        ? `index${ext}`
        : normalizePosix(path.posix.join(trimmedBase, `index${ext}`));
    if (fileMap.has(indexCandidate)) {
      return fileMap.get(indexCandidate);
    }
  }
  return undefined;
}

function resolveSpecifier(
  specifier: string,
  fromFilePath: string,
  fileMap: Map<string, FileInstance>,
  tsConfig?: TsPathConfig
): FileInstance | undefined {
  if (!specifier) {
    return undefined;
  }

  // 1. Relative imports (including "." and "..")
  if (
    specifier === "." ||
    specifier === ".." ||
    specifier.startsWith("./") ||
    specifier.startsWith("../")
  ) {
    const fromDir = path.posix.dirname(fromFilePath.replace(/\\/g, "/"));
    const joined = fromDir === "." ? specifier : path.posix.join(fromDir, specifier);
    return tryMatchFile(joined, fileMap);
  }

  // 2. tsconfig paths aliases (e.g. "@/*": ["src/*"])
  if (tsConfig?.paths) {
    const baseUrl = tsConfig.baseUrl ? normalizePosix(tsConfig.baseUrl) : "";
    for (const [pattern, targets] of Object.entries(tsConfig.paths)) {
      const starIndex = pattern.indexOf("*");
      if (starIndex >= 0) {
        const prefix = pattern.slice(0, starIndex);
        const suffix = pattern.slice(starIndex + 1);
        if (specifier.startsWith(prefix) && specifier.endsWith(suffix)) {
          const matched = specifier.slice(prefix.length, specifier.length - suffix.length);
          for (const target of targets) {
            const replaced = target.replace("*", matched);
            const candidate = baseUrl && baseUrl !== "." ? path.posix.join(baseUrl, replaced) : replaced;
            const found = tryMatchFile(candidate, fileMap);
            if (found) {
              return found;
            }
          }
        }
      } else if (specifier === pattern) {
        for (const target of targets) {
          const candidate = baseUrl && baseUrl !== "." ? path.posix.join(baseUrl, target) : target;
          const found = tryMatchFile(candidate, fileMap);
          if (found) {
            return found;
          }
        }
      }
    }
  }

  // 3. baseUrl fallback
  if (tsConfig?.baseUrl) {
    const candidate = path.posix.join(normalizePosix(tsConfig.baseUrl), specifier);
    const found = tryMatchFile(candidate, fileMap);
    if (found) {
      return found;
    }
  }

  return undefined;
}

/**
 * Resolves internal module dependencies across all non-test files in O(n).
 */
export function populateInternalDependencies(
  files: FileInstance[],
  tsConfig?: TsPathConfig
): void {
  const nonTestFiles = files.filter(
    (f) =>
      f.classes.length > 0 &&
      f.classes.every((c) => c.layerAnnotation !== "TESTING")
  );

  const fileMap = new Map<string, FileInstance>();
  for (const file of nonTestFiles) {
    fileMap.set(normalizePosix(file.filePath), file);
  }

  const dependentsByFqn = new Map<string, Set<string>>();

  for (const file of nonTestFiles) {
    const targetFqns = new Set<string>();
    for (const specifier of file.importedPackages) {
      const targetFile = resolveSpecifier(specifier, file.filePath, fileMap, tsConfig);
      if (targetFile && targetFile !== file) {
        for (const targetCls of targetFile.classes) {
          targetFqns.add(targetCls.qualifiedName);
        }
      }
    }

    for (const cls of file.classes) {
      const deps = Array.from(targetFqns).filter((fqn) => fqn !== cls.qualifiedName);
      cls.classDependencies = deps;
      for (const depFqn of deps) {
        let dependents = dependentsByFqn.get(depFqn);
        if (!dependents) {
          dependents = new Set<string>();
          dependentsByFqn.set(depFqn, dependents);
        }
        dependents.add(cls.qualifiedName);
      }
    }
  }

  for (const file of nonTestFiles) {
    for (const cls of file.classes) {
      const dependents = dependentsByFqn.get(cls.qualifiedName);
      cls.dependentClasses = dependents ? Array.from(dependents) : [];
    }
  }
}
