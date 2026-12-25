package io.github.opsord.architecture_evaluator_backend.modules.orchestrator;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.GitMetadataDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.AnalysisCancelledException;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.GitMetadataService;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.JavaSpringAnalyzer;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.LanguageAnalyzer;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.OrchestratorService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.DetectedProject;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.ProjectLanguage;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.services.ScannerService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OrchestratorServiceCoverageTest {

    @Mock
    private ScannerService scannerService;

    @Mock
    private JavaSpringAnalyzer javaSpringAnalyzer;

    @Mock
    private GitMetadataService gitMetadataService;

    @Test
    void orchestrateProjectAnalysis_combinesMultiProjectAndScalesProgress(@TempDir Path tempDir) throws IOException {
        Path extracted = Files.createDirectories(tempDir.resolve("extracted"));
        Files.createDirectories(extracted.resolve("demo-workspace-main"));

        DetectedProject javaProj = new DetectedProject(extracted.resolve("backend").toFile(), "backend", ProjectLanguage.JAVA);
        DetectedProject tsProj = new DetectedProject(extracted.resolve("frontend").toFile(), "frontend", ProjectLanguage.TYPESCRIPT);

        when(scannerService.detectProjects(any(File.class))).thenReturn(List.of(javaProj, tsProj));
        when(gitMetadataService.extractFromDirectory(any(File.class), any())).thenReturn(Optional.empty());

        LanguageAnalyzer fakeJava = new LanguageAnalyzer() {
            @Override
            public boolean supports(ProjectLanguage language) {
                return language == ProjectLanguage.JAVA;
            }

            @Override
            public ProjectAnalysisInstance analyze(DetectedProject detectedProject) {
                ProjectAnalysisInstance p = new ProjectAnalysisInstance();
                p.setProjectName("backend");
                p.setLanguage(ProjectLanguage.JAVA);
                return p;
            }
        };

        LanguageAnalyzer fakeTs = new LanguageAnalyzer() {
            @Override
            public boolean supports(ProjectLanguage language) {
                return language == ProjectLanguage.TYPESCRIPT;
            }

            @Override
            public ProjectAnalysisInstance analyze(DetectedProject detectedProject) {
                ProjectAnalysisInstance p = new ProjectAnalysisInstance();
                p.setProjectName("frontend");
                p.setLanguage(ProjectLanguage.TYPESCRIPT);
                return p;
            }
        };

        OrchestratorService service = new OrchestratorService(
                scannerService,
                List.of(fakeJava, fakeTs),
                javaSpringAnalyzer,
                gitMetadataService
        );

        List<String> progressEvents = new ArrayList<>();
        ProjectAnalysisInstance result = service.orchestrateProjectAnalysis(
                extracted.toString(),
                null,
                (stage, progress, detail) -> progressEvents.add(stage + ":" + progress)
        );

        assertEquals("demo-workspace", result.getProjectName());
        assertNotNull(result.getSubProjects());
        assertEquals(2, result.getSubProjects().size());
        assertTrue(progressEvents.stream().anyMatch(e -> e.startsWith("SCANNING:")));
        assertTrue(progressEvents.stream().anyMatch(e -> e.startsWith("ANALYZING:")));
    }

    @Test
    void orchestrateProjectAnalysis_usesGitRepoNameAndHandlesBlankPathAndCancelledException(@TempDir Path tempDir) throws IOException {
        OrchestratorService service = new OrchestratorService(
                scannerService,
                List.of(),
                javaSpringAnalyzer,
                gitMetadataService
        );

        assertThrows(IOException.class, () -> service.orchestrateProjectAnalysis("   "));

        AnalysisCancelledException cancelled = new AnalysisCancelledException();
        assertEquals("Analysis job was cancelled", cancelled.getMessage());

        DetectedProject p1 = new DetectedProject(tempDir.toFile(), "a", ProjectLanguage.JAVA);
        DetectedProject p2 = new DetectedProject(tempDir.toFile(), "b", ProjectLanguage.JAVA);
        when(scannerService.detectProjects(any(File.class))).thenReturn(List.of(p1, p2));

        LanguageAnalyzer okAnalyzer = new LanguageAnalyzer() {
            @Override
            public boolean supports(ProjectLanguage language) {
                return language == ProjectLanguage.JAVA;
            }

            @Override
            public ProjectAnalysisInstance analyze(DetectedProject detectedProject) {
                ProjectAnalysisInstance instance = new ProjectAnalysisInstance();
                instance.setProjectName(detectedProject.relativePath());
                return instance;
            }
        };

        OrchestratorService gitService = new OrchestratorService(
                scannerService,
                List.of(okAnalyzer),
                javaSpringAnalyzer,
                gitMetadataService
        );
        GitMetadataDTO meta = GitMetadataDTO.builder()
                .repositoryUrl("https://github.com/acme/my-platform.git")
                .branch("main")
                .build();

        ProjectAnalysisInstance result = gitService.orchestrateProjectAnalysis(tempDir.toString(), meta);
        assertEquals("my-platform", result.getProjectName());
        assertEquals(2, result.getSubProjects().size());
    }

    @Test
    void orchestrateProjectAnalysis_handlesFallbackAndFailurePaths(@TempDir Path tempDir) throws IOException {
        when(scannerService.detectProjects(any(File.class))).thenReturn(List.of());
        when(scannerService.findProjectRoot(any(File.class))).thenReturn(null);

        OrchestratorService emptyService = new OrchestratorService(
                scannerService, List.of(), javaSpringAnalyzer, gitMetadataService);
        assertThrows(IOException.class, () -> emptyService.orchestrateProjectAnalysis(tempDir.toString()));

        DetectedProject tsProj = new DetectedProject(tempDir.toFile(), ".", ProjectLanguage.TYPESCRIPT);
        when(scannerService.detectProjects(any(File.class))).thenReturn(List.of(tsProj));
        when(gitMetadataService.extractFromDirectory(any(File.class), any())).thenReturn(Optional.empty());
        assertThrows(IOException.class, () -> emptyService.orchestrateProjectAnalysis(tempDir.toString()));

        LanguageAnalyzer failingAnalyzer = new LanguageAnalyzer() {
            @Override
            public boolean supports(ProjectLanguage language) {
                return language == ProjectLanguage.TYPESCRIPT;
            }

            @Override
            public ProjectAnalysisInstance analyze(DetectedProject detectedProject) throws IOException {
                throw new IOException("boom");
            }
        };
        OrchestratorService failingService = new OrchestratorService(
                scannerService, List.of(failingAnalyzer), javaSpringAnalyzer, gitMetadataService);
        IOException ex = assertThrows(IOException.class, () -> failingService.orchestrateProjectAnalysis(tempDir.toString()));
        assertEquals("boom", ex.getMessage());
    }
}
