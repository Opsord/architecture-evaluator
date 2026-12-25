package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.GitMetadataDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.File;
import java.io.IOException;

@Service
@RequiredArgsConstructor
public class ProjectIngestionService {

    private final FileManagerService fileManagerService;
    private final OrchestratorService orchestratorService;

    public ProjectAnalysisInstance analyzeUploadedArchive(MultipartFile projectArchive) throws IOException {
        return analyzeUploadedArchive(projectArchive, AnalysisProgressListener.NOOP);
    }

    public ProjectAnalysisInstance analyzeUploadedArchive(
            MultipartFile projectArchive,
            AnalysisProgressListener progressListener
    ) throws IOException {
        AnalysisProgressListener listener = AnalysisProgressListener.orNoop(progressListener);
        File uploadedFile = fileManagerService.saveUploadedFile(projectArchive);
        return analyzeSavedArchive(uploadedFile, listener);
    }

    public ProjectAnalysisInstance analyzeSavedArchive(
            File uploadedFile,
            AnalysisProgressListener progressListener
    ) throws IOException {
        if (uploadedFile == null) {
            throw new IOException("Uploaded archive file is missing");
        }
        AnalysisProgressListener listener = AnalysisProgressListener.orNoop(progressListener);
        File tempDir = uploadedFile.getParentFile();
        try {
            listener.onProgress("EXTRACTING", 25, "Extracting uploaded archive...");
            File extractedDir = fileManagerService.extractArchive(uploadedFile);
            return orchestratorService.orchestrateProjectAnalysis(extractedDir.getAbsolutePath(), null, listener);
        } finally {
            if (tempDir != null) {
                fileManagerService.deleteRecursively(tempDir);
            }
        }
    }

    public ProjectAnalysisInstance analyzeGitHubRepository(String repoUrl) throws IOException {
        return analyzeGitHubRepository(repoUrl, AnalysisProgressListener.NOOP);
    }

    public ProjectAnalysisInstance analyzeGitHubRepository(
            String repoUrl,
            AnalysisProgressListener progressListener
    ) throws IOException {
        AnalysisProgressListener listener = AnalysisProgressListener.orNoop(progressListener);
        File tempDir = null;
        try {
            listener.onProgress("DOWNLOADING", 15, "Downloading repository from GitHub...");
            FileManagerService.GitHubDownloadResult download =
                    fileManagerService.downloadGitHubRepositoryWithMetadata(repoUrl);
            if (download == null || download.zipFile() == null) {
                throw new IOException("Downloaded GitHub archive is missing");
            }
            File zipFile = download.zipFile();
            tempDir = zipFile.getParentFile();
            listener.onProgress("EXTRACTING", 35, "Extracting repository archive...");
            File extractedDir = fileManagerService.extractArchive(zipFile);
            GitMetadataDTO gitMetadata = GitMetadataDTO.builder()
                    .repositoryUrl(download.repositoryUrl())
                    .branch(download.resolvedBranch())
                    .sourceType("GITHUB")
                    .build();
            return orchestratorService.orchestrateProjectAnalysis(
                    extractedDir.getAbsolutePath(),
                    gitMetadata,
                    listener
            );
        } finally {
            if (tempDir != null) {
                fileManagerService.deleteRecursively(tempDir);
            }
        }
    }
}
