package io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.services;

import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.DetectedProject;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.ProjectLanguage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

@Service
public class ScannerService {

    private static final Logger logger = LoggerFactory.getLogger(ScannerService.class);

    private static final Set<String> DEFAULT_IGNORED_FOLDERS = Set.of(
            "target", "build", ".git", "node_modules",
            ".idea", ".vscode", "out", "dist", "coverage", ".next", ".nuxt", ".turbo");

    private static final List<String> GRADLE_FILES = List.of("build.gradle", "build.gradle.kts");

    private static final Set<String> NODE_SOURCE_EXTENSIONS = Set.of(
            ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs");

    public List<DetectedProject> detectProjects(File rootDir) {
        if (!isValidDirectory(rootDir)) {
            return List.of();
        }
        List<DetectedProject> detected = new ArrayList<>();
        Path basePath = rootDir.toPath().toAbsolutePath().normalize();
        collectProjects(rootDir, basePath, detected);

        detected.sort(Comparator
                .comparingInt((DetectedProject dp) -> pathDepth(dp.relativePath()))
                .thenComparingInt(dp -> dp.language() == ProjectLanguage.JAVA ? 0 : 1)
                .thenComparing(DetectedProject::relativePath));
        return detected;
    }

    private void collectProjects(File directory, Path basePath, List<DetectedProject> detected) {
        if (!isValidDirectory(directory)) {
            return;
        }
        String relPath = buildRelativePath(basePath, directory);

        if (isProjectRoot(directory)) {
            detected.add(new DetectedProject(directory, relPath, ProjectLanguage.JAVA));
            return;
        }

        File[] subDirectories = directory.listFiles(File::isDirectory);
        int sizeBeforeChildren = detected.size();
        boolean hasPackageJson = new File(directory, "package.json").isFile();

        if (hasPackageJson) {
            // Check child directories first so a monorepo root package.json never hides child Java/Node projects
            if (subDirectories != null) {
                for (File subDir : subDirectories) {
                    if (DEFAULT_IGNORED_FOLDERS.contains(subDir.getName())) {
                        continue;
                    }
                    collectProjects(subDir, basePath, detected);
                }
            }
            // If no child subprojects were found and this directory has analyzable Node/TS code, register it
            if (detected.size() == sizeBeforeChildren && hasAnalyzableNodeSource(directory)) {
                ProjectLanguage lang = detectNodeLanguage(directory);
                detected.add(new DetectedProject(directory, relPath, lang));
            }
            return;
        }

        if (subDirectories == null) {
            return;
        }
        for (File subDir : subDirectories) {
            if (DEFAULT_IGNORED_FOLDERS.contains(subDir.getName())) {
                continue;
            }
            collectProjects(subDir, basePath, detected);
        }
    }

    private boolean hasAnalyzableNodeSource(File directory) {
        try (var stream = Files.walk(directory.toPath(), 4)) {
            return stream.filter(Files::isRegularFile)
                    .filter(p -> !isInsideIgnoredDir(directory.toPath(), p))
                    .map(p -> p.getFileName().toString().toLowerCase())
                    .filter(name -> !name.endsWith(".d.ts") && !name.endsWith(".min.js") && !name.contains(".config."))
                    .anyMatch(name -> NODE_SOURCE_EXTENSIONS.stream().anyMatch(name::endsWith));
        } catch (IOException e) {
            return false;
        }
    }

    private boolean isInsideIgnoredDir(Path root, Path file) {
        Path rel = root.relativize(file);
        for (int i = 0; i < rel.getNameCount() - 1; i++) {
            if (DEFAULT_IGNORED_FOLDERS.contains(rel.getName(i).toString())) {
                return true;
            }
        }
        return false;
    }

    private ProjectLanguage detectNodeLanguage(File directory) {
        if (new File(directory, "tsconfig.json").isFile()) {
            return ProjectLanguage.TYPESCRIPT;
        }
        try (var stream = Files.walk(directory.toPath(), 4)) {
            boolean hasTs = stream.filter(Files::isRegularFile)
                    .filter(p -> !isInsideIgnoredDir(directory.toPath(), p))
                    .map(p -> p.getFileName().toString().toLowerCase())
                    .filter(name -> !name.endsWith(".d.ts"))
                    .anyMatch(name -> name.endsWith(".ts") || name.endsWith(".tsx"));
            return hasTs ? ProjectLanguage.TYPESCRIPT : ProjectLanguage.JAVASCRIPT;
        } catch (IOException e) {
            return ProjectLanguage.JAVASCRIPT;
        }
    }

    private String buildRelativePath(Path basePath, File directory) {
        Path rel = basePath.relativize(directory.toPath().toAbsolutePath().normalize());
        String normalized = rel.toString().replace("\\", "/");
        return normalized.isEmpty() ? "." : normalized;
    }

    private int pathDepth(String relativePath) {
        if (relativePath == null || relativePath.isEmpty() || ".".equals(relativePath)) {
            return 0;
        }
        return relativePath.split("/").length;
    }

    public File findProjectRoot(File file) {
        if (!isValidDirectory(file)) {
            return null;
        }

        logger.info("Scanning directory: {}", file.getAbsolutePath());
        if (isProjectRoot(file)) {
            logger.info("Project root found: {}", file.getAbsolutePath());
            return file;
        }

        return scanSubdirectoriesForProjectRoot(file);
    }

    public File findPomFile(File projectDirectory) {
        if (projectDirectory == null || !projectDirectory.isDirectory()) {
            logger.warn("Invalid project directory: {}",
                    projectDirectory != null ? projectDirectory.getAbsolutePath() : "null");
            return null;
        }

        File pomFile = new File(projectDirectory, "pom.xml");
        if (pomFile.exists()) {
            logger.info("Found `pom.xml` file at: {}", pomFile.getAbsolutePath());
            return pomFile;
        }

        logger.warn("No `pom.xml` file found in directory: {}", projectDirectory.getAbsolutePath());
        return null;
    }

    private boolean isValidDirectory(File file) {
        if (file == null || !file.isDirectory()) {
            logger.warn("Invalid starting directory");
            return false;
        }

        if (DEFAULT_IGNORED_FOLDERS.contains(file.getName())) {
            logger.info("Skipping ignored folder");
            return false;
        }

        return true;
    }

    /**
     * Checks if a directory is a project root by verifying the presence of
     * `pom.xml` or Gradle build file and `src`.
     */
    private boolean isProjectRoot(File directory) {
        boolean hasSrc = new File(directory, "src").exists();
        boolean hasPom = new File(directory, "pom.xml").exists();
        boolean hasGradle = GRADLE_FILES.stream().anyMatch(f -> new File(directory, f).exists());
        return hasSrc && (hasPom || hasGradle);
    }

    private File scanSubdirectoriesForProjectRoot(File directory) {
        File[] subDirectories = directory.listFiles(File::isDirectory);
        if (subDirectories == null) {
            return null;
        }

        for (File subDir : subDirectories) {
            if (DEFAULT_IGNORED_FOLDERS.contains(subDir.getName())) {
                continue;
            }

            File projectRoot = findProjectRoot(subDir);
            if (projectRoot != null) {
                return projectRoot;
            }
        }

        logger.warn("No project root found in directory: {}", directory.getAbsolutePath());
        return null;
    }
}