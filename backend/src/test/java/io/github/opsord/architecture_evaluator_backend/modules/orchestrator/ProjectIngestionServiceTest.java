package io.github.opsord.architecture_evaluator_backend.modules.orchestrator;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.GitMetadataDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.AnalysisProgressListener;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.FileManagerService;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.OrchestratorService;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.ProjectIngestionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProjectIngestionServiceTest {

    @Mock
    private FileManagerService fileManagerService;

    @Mock
    private OrchestratorService orchestratorService;

    private ProjectIngestionService ingestionService;

    @BeforeEach
    void setUp() {
        ingestionService = new ProjectIngestionService(fileManagerService, orchestratorService);
    }

    @Test
    void analyzeUploadedArchive_savesExtractsOrchestratesAndCleansUp(@TempDir Path tempDir) throws IOException {
        File savedZip = Files.writeString(tempDir.resolve("upload.zip"), "zip").toFile();
        File extractedDir = Files.createDirectories(tempDir.resolve("extracted")).toFile();
        ProjectAnalysisInstance expected = new ProjectAnalysisInstance();
        MockMultipartFile multipart = new MockMultipartFile("project", "upload.zip", "application/zip", "zip".getBytes());

        when(fileManagerService.saveUploadedFile(multipart)).thenReturn(savedZip);
        when(fileManagerService.extractArchive(savedZip)).thenReturn(extractedDir);
        when(orchestratorService.orchestrateProjectAnalysis(eq(extractedDir.getAbsolutePath()), isNull(), any()))
                .thenReturn(expected);

        ProjectAnalysisInstance result = ingestionService.analyzeUploadedArchive(multipart);

        assertSame(expected, result);
        verify(fileManagerService).deleteRecursively(tempDir.toFile());
    }

    @Test
    void analyzeSavedArchive_throwsOnNullFileAndCleansUpOnExtractionError(@TempDir Path tempDir) throws IOException {
        assertThrows(IOException.class, () -> ingestionService.analyzeSavedArchive(null, null));

        File savedZip = Files.writeString(tempDir.resolve("bad.zip"), "bad").toFile();
        when(fileManagerService.extractArchive(savedZip)).thenThrow(new IOException("corrupt"));

        List<String> stages = new ArrayList<>();
        assertThrows(IOException.class, () -> ingestionService.analyzeSavedArchive(
                savedZip,
                (stage, progress, detail) -> stages.add(stage)
        ));

        assertEquals(List.of("EXTRACTING"), stages);
        verify(fileManagerService).deleteRecursively(tempDir.toFile());
    }

    @Test
    void analyzeGitHubRepository_propagatesMetadataAndCleansUp(@TempDir Path tempDir) throws IOException {
        File zipFile = Files.writeString(tempDir.resolve("repo.zip"), "zip").toFile();
        File extractedDir = Files.createDirectories(tempDir.resolve("extracted")).toFile();
        ProjectAnalysisInstance expected = new ProjectAnalysisInstance();

        when(fileManagerService.downloadGitHubRepositoryWithMetadata("https://github.com/acme/demo"))
                .thenReturn(new FileManagerService.GitHubDownloadResult(zipFile, "https://github.com/acme/demo", "main"));
        when(fileManagerService.extractArchive(zipFile)).thenReturn(extractedDir);
        when(orchestratorService.orchestrateProjectAnalysis(eq(extractedDir.getAbsolutePath()), any(GitMetadataDTO.class), any()))
                .thenReturn(expected);

        List<String> stages = new ArrayList<>();
        ProjectAnalysisInstance result = ingestionService.analyzeGitHubRepository(
                "https://github.com/acme/demo",
                (stage, progress, detail) -> stages.add(stage)
        );

        assertSame(expected, result);
        assertEquals(List.of("DOWNLOADING", "EXTRACTING"), stages);

        ArgumentCaptor<GitMetadataDTO> metaCaptor = ArgumentCaptor.forClass(GitMetadataDTO.class);
        verify(orchestratorService).orchestrateProjectAnalysis(
                eq(extractedDir.getAbsolutePath()),
                metaCaptor.capture(),
                any(AnalysisProgressListener.class)
        );
        assertEquals("https://github.com/acme/demo", metaCaptor.getValue().getRepositoryUrl());
        assertEquals("main", metaCaptor.getValue().getBranch());
        assertEquals("GITHUB", metaCaptor.getValue().getSourceType());
        verify(fileManagerService).deleteRecursively(tempDir.toFile());
    }

    @Test
    void analyzeGitHubRepository_defaultOverloadHandlesMissingDownload() throws IOException {
        when(fileManagerService.downloadGitHubRepositoryWithMetadata("https://github.com/acme/empty"))
                .thenReturn(null);

        IOException ex = assertThrows(
                IOException.class,
                () -> ingestionService.analyzeGitHubRepository("https://github.com/acme/empty")
        );
        assertTrue(ex.getMessage().contains("Downloaded GitHub archive is missing"));
    }
}
