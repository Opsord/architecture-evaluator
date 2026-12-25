package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.GitMetadataDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.file_instance.FileInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.services.file_instance.FileInstanceService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.ProcessedClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.FileAnalysisService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.ArchitecturalSignalsService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.DetectedProject;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.ProjectLanguage;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.services.GradleScannerService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.services.PomScannerService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.services.ScannerService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.services.SrcScannerService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Service
public class OrchestratorService {

    private static final Logger logger = LoggerFactory.getLogger(OrchestratorService.class);

    private final ScannerService scannerService;
    private final List<LanguageAnalyzer> languageAnalyzers;
    private final JavaSpringAnalyzer javaSpringAnalyzer;
    private final GitMetadataService gitMetadataService;

    @Autowired
    public OrchestratorService(
            ScannerService scannerService,
            List<LanguageAnalyzer> languageAnalyzers,
            JavaSpringAnalyzer javaSpringAnalyzer,
            GitMetadataService gitMetadataService) {
        this.scannerService = scannerService;
        this.languageAnalyzers = languageAnalyzers;
        this.javaSpringAnalyzer = javaSpringAnalyzer;
        this.gitMetadataService = gitMetadataService;
    }

    /**
     * Backwards-compatible constructor for existing Java-only unit and integration tests.
     */
    public OrchestratorService(
            ScannerService scannerService,
            PomScannerService pomScannerService,
            GradleScannerService gradleScannerService,
            SrcScannerService srcScannerService,
            FileAnalysisService analysisService,
            FileInstanceService fileInstanceService,
            ArchitecturalSignalsService architecturalSignalsService) {
        JavaSpringAnalyzer javaAnalyzer = new JavaSpringAnalyzer(
                pomScannerService,
                gradleScannerService,
                srcScannerService,
                analysisService,
                fileInstanceService,
                architecturalSignalsService);
        this.scannerService = scannerService;
        this.javaSpringAnalyzer = javaAnalyzer;
        this.languageAnalyzers = List.of(javaAnalyzer);
        this.gitMetadataService = new GitMetadataService();
    }

    public ProjectAnalysisInstance orchestrateProjectAnalysis(String projectPath) throws IOException {
        return orchestrateProjectAnalysis(projectPath, null, AnalysisProgressListener.NOOP);
    }

    public ProjectAnalysisInstance orchestrateProjectAnalysis(
            String projectPath,
            GitMetadataDTO externalGitMetadata) throws IOException {
        return orchestrateProjectAnalysis(projectPath, externalGitMetadata, AnalysisProgressListener.NOOP);
    }

    public ProjectAnalysisInstance orchestrateProjectAnalysis(
            String projectPath,
            GitMetadataDTO externalGitMetadata,
            AnalysisProgressListener progressListener) throws IOException {
        if (projectPath == null || projectPath.isBlank()) {
            throw new IOException("Project path is required");
        }
        AnalysisProgressListener listener = AnalysisProgressListener.orNoop(progressListener);
        boolean isNoopListener = progressListener == null || progressListener == AnalysisProgressListener.NOOP;
        logger.info("Starting orchestration for project");
        listener.onProgress("SCANNING", 45, "Scanning project structure...");

        File rootDir = new File(projectPath);
        List<DetectedProject> detectedProjects = resolveDetectedProjects(rootDir);

        GitMetadataDTO resolvedGitMetadata = externalGitMetadata != null
                ? externalGitMetadata
                : gitMetadataService.extractFromDirectory(rootDir, "LOCAL").orElse(null);

        List<ProjectAnalysisInstance> analyzedProjects = analyzeDetectedProjects(
                detectedProjects,
                resolvedGitMetadata,
                listener,
                isNoopListener
        );

        ProjectAnalysisInstance primary = combineAnalyzedProjects(analyzedProjects, rootDir, resolvedGitMetadata);
        logger.info("Orchestration completed for {} project(s)", analyzedProjects.size());
        return primary;
    }

    private List<DetectedProject> resolveDetectedProjects(File rootDir) throws IOException {
        List<DetectedProject> detectedProjects = scannerService.detectProjects(rootDir);
        if (detectedProjects != null && !detectedProjects.isEmpty()) {
            return detectedProjects;
        }
        // Backwards-compatible fallback for tests or custom layouts
        File fallbackRoot = scannerService.findProjectRoot(rootDir);
        if (fallbackRoot == null) {
            logger.warn("Project root not found");
            throw new IOException("Project root not found");
        }
        return List.of(new DetectedProject(fallbackRoot, ".", ProjectLanguage.JAVA));
    }

    private List<ProjectAnalysisInstance> analyzeDetectedProjects(
            List<DetectedProject> detectedProjects,
            GitMetadataDTO resolvedGitMetadata,
            AnalysisProgressListener listener,
            boolean isNoopListener) throws IOException {
        List<ProjectAnalysisInstance> analyzedProjects = new ArrayList<>();
        IOException lastError = null;
        int totalProjects = detectedProjects.size();

        for (int index = 0; index < totalProjects; index++) {
            DetectedProject detected = detectedProjects.get(index);
            Optional<LanguageAnalyzer> analyzer = findAnalyzer(detected.language());
            if (analyzer.isEmpty()) {
                logger.warn("No analyzer registered for language {}", detected.language());
                continue;
            }
            AnalysisProgressListener projectListener = buildProjectProgressListener(
                    detected, index, totalProjects, listener, isNoopListener
            );
            try {
                ProjectAnalysisInstance result = analyzer.get().analyze(detected, projectListener);
                if (resolvedGitMetadata != null) {
                    result.setGitMetadata(resolvedGitMetadata);
                }
                analyzedProjects.add(result);
            } catch (IOException e) {
                logger.warn("Skipping subproject {} ({}) due to analysis error: {}",
                        detected.relativePath(), detected.language(), e.getMessage());
                lastError = e;
            }
        }

        if (analyzedProjects.isEmpty()) {
            if (lastError != null) {
                throw lastError;
            }
            throw new IOException("No supported source files found in the project");
        }
        return analyzedProjects;
    }

    private AnalysisProgressListener buildProjectProgressListener(
            DetectedProject detected,
            int index,
            int totalProjects,
            AnalysisProgressListener listener,
            boolean isNoopListener) {
        String projectLabel = detected.relativePath() != null && !detected.relativePath().equals(".")
                ? detected.relativePath()
                : detected.language().name().toLowerCase() + " codebase";
        int stageStart = 55 + (int) Math.round((index * 38.0) / Math.max(1, totalProjects));
        int stageEnd = 55 + (int) Math.round(((index + 1) * 38.0) / Math.max(1, totalProjects));
        String prefix = totalProjects > 1
                ? String.format("[%d/%d %s] ", index + 1, totalProjects, projectLabel)
                : "";
        String detail = totalProjects > 1
                ? String.format("Analyzing %s (%d/%d)...", projectLabel, index + 1, totalProjects)
                : String.format("Analyzing %s...", projectLabel);
        listener.onProgress("ANALYZING", stageStart, detail);
        if (isNoopListener) {
            return AnalysisProgressListener.NOOP;
        }
        return (subStage, subProgress, subDetail) -> {
            int clamped = Math.clamp(subProgress, 0, 100);
            int scaled = stageStart + (int) Math.round(((stageEnd - stageStart) * clamped) / 100.0);
            String combinedDetail = (subDetail != null && !subDetail.isBlank())
                    ? prefix + subDetail
                    : detail;
            String effectiveStage = subStage != null ? subStage : "ANALYZING";
            listener.onProgress(effectiveStage, scaled, combinedDetail);
        };
    }

    private ProjectAnalysisInstance combineAnalyzedProjects(
            List<ProjectAnalysisInstance> analyzedProjects,
            File rootDir,
            GitMetadataDTO resolvedGitMetadata) {
        ProjectAnalysisInstance primary = analyzedProjects.get(0);
        if (analyzedProjects.size() > 1) {
            List<ProjectAnalysisInstance> subProjectList = new ArrayList<>(analyzedProjects.size());
            subProjectList.add(shallowCopyWithoutSubProjects(primary));
            for (int i = 1; i < analyzedProjects.size(); i++) {
                subProjectList.add(analyzedProjects.get(i));
            }
            String workspaceName = resolveWorkspaceName(rootDir, resolvedGitMetadata, primary.getProjectName());
            primary.setProjectName(workspaceName);
            primary.setSubProjects(subProjectList);
        }
        return primary;
    }

    private String resolveWorkspaceName(File rootDir, GitMetadataDTO gitMetadata, String fallbackName) {
        String repoName = extractRepoNameFromGitMetadata(gitMetadata);
        if (repoName != null) {
            return repoName;
        }
        String dirName = extractWorkspaceNameFromDir(rootDir);
        return dirName != null ? dirName : fallbackName;
    }

    private String extractRepoNameFromGitMetadata(GitMetadataDTO gitMetadata) {
        if (gitMetadata == null || gitMetadata.getRepositoryUrl() == null || gitMetadata.getRepositoryUrl().isBlank()) {
            return null;
        }
        String url = gitMetadata.getRepositoryUrl().trim();
        if (url.endsWith("/")) {
            url = url.substring(0, url.length() - 1);
        }
        if (url.endsWith(".git")) {
            url = url.substring(0, url.length() - 4);
        }
        int slash = Math.max(url.lastIndexOf('/'), url.lastIndexOf(':'));
        if (slash >= 0 && slash + 1 < url.length()) {
            String repoName = url.substring(slash + 1).trim();
            if (!repoName.isBlank()) {
                return repoName;
            }
        }
        return null;
    }

    private String extractWorkspaceNameFromDir(File rootDir) {
        if (rootDir == null) {
            return null;
        }
        String dirName = rootDir.getName();
        if ("extracted".equals(dirName)) {
            return extractSingleExtractedChildName(rootDir);
        }
        return !dirName.isBlank() ? dirName : null;
    }

    private String extractSingleExtractedChildName(File extractedRoot) {
        try {
            java.nio.file.Path canonicalRoot = extractedRoot.toPath().toRealPath();
            try (java.util.stream.Stream<java.nio.file.Path> entries = java.nio.file.Files.list(canonicalRoot)) {
                List<java.nio.file.Path> dirs = entries
                        .filter(java.nio.file.Files::isDirectory)
                        .limit(2)
                        .toList();
                if (dirs.size() != 1) {
                    return null;
                }
                java.nio.file.Path child = dirs.get(0);
                if (!child.normalize().startsWith(canonicalRoot)) {
                    return null;
                }
                return stripDefaultBranchSuffix(child.getFileName().toString());
            }
        } catch (IOException ignored) {
            return null;
        }
    }

    private String stripDefaultBranchSuffix(String name) {
        String result = name;
        if (result.endsWith("-main")) {
            result = result.substring(0, result.length() - 5);
        } else if (result.endsWith("-master")) {
            result = result.substring(0, result.length() - 7);
        }
        return !result.isBlank() ? result : null;
    }

    private ProjectAnalysisInstance shallowCopyWithoutSubProjects(ProjectAnalysisInstance source) {
        ProjectAnalysisInstance copy = new ProjectAnalysisInstance();
        copy.setProjectName(source.getProjectName());
        copy.setLanguage(source.getLanguage());
        copy.setRootPath(source.getRootPath());
        copy.setEntities(source.getEntities());
        copy.setDocuments(source.getDocuments());
        copy.setRepositories(source.getRepositories());
        copy.setServices(source.getServices());
        copy.setControllers(source.getControllers());
        copy.setTestClasses(source.getTestClasses());
        copy.setOtherClasses(source.getOtherClasses());
        copy.setPomFile(source.getPomFile());
        copy.setGradleFile(source.getGradleFile());
        copy.setPackageJsonFile(source.getPackageJsonFile());
        copy.setGitMetadata(source.getGitMetadata());
        return copy;
    }

    private Optional<LanguageAnalyzer> findAnalyzer(ProjectLanguage language) {
        if (languageAnalyzers == null) {
            return Optional.empty();
        }
        return languageAnalyzers.stream()
                .filter(a -> a.supports(language))
                .findFirst();
    }

    public ProjectAnalysisInstance organizeProjectAnalysis(List<ProcessedClassInstance> processedClasses) {
        return ProjectAnalysisOrganizer.organize(processedClasses);
    }

    public void populateClassDependencies(List<FileInstance> allFiles) {
        if (javaSpringAnalyzer != null) {
            javaSpringAnalyzer.populateClassDependencies(allFiles);
        }
    }
}
