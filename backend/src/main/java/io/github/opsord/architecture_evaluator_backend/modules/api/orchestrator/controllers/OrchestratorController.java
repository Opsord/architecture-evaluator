package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.controllers;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.AnalysisJobStatusDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.AnalysisJobService;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.OrchestratorService;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.ProjectIngestionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.Map;

@RestController
@RequestMapping("/api/orchestrator")
public class OrchestratorController {

    private static final Logger logger = LoggerFactory.getLogger(OrchestratorController.class);
    private final OrchestratorService orchestratorService;
    private final ProjectIngestionService projectIngestionService;
    private final AnalysisJobService analysisJobService;
    private final boolean localAnalysisEnabled;

    @Autowired
    public OrchestratorController(
            OrchestratorService orchestratorService,
            ProjectIngestionService projectIngestionService,
            AnalysisJobService analysisJobService,
            @Value("${archev.local-analysis.enabled:false}") boolean localAnalysisEnabled
    ) {
        this.orchestratorService = orchestratorService;
        this.projectIngestionService = projectIngestionService;
        this.analysisJobService = analysisJobService;
        this.localAnalysisEnabled = localAnalysisEnabled;
    }

    public OrchestratorController(
            OrchestratorService orchestratorService,
            ProjectIngestionService projectIngestionService,
            boolean localAnalysisEnabled
    ) {
        this(orchestratorService, projectIngestionService, null, localAnalysisEnabled);
    }

    @PostMapping("/analyze")
    public ResponseEntity<ProjectAnalysisInstance> analyzeProject(@RequestParam String projectPath) throws IOException {
        if (!localAnalysisEnabled) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Local filesystem analysis is disabled in this environment."
            );
        }
        String safeProjectPath = projectPath.replaceAll("[\\r\\n]", "_");
        logger.info("Received request to analyze project locally: {}", safeProjectPath);
        ProjectAnalysisInstance result = orchestratorService.orchestrateProjectAnalysis(projectPath);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/analyze-upload")
    public ResponseEntity<ProjectAnalysisInstance> analyzeProject(@RequestParam("project") MultipartFile projectFolder)
            throws IOException {
        logger.info("Received request to analyze project from uploaded archive");
        ProjectAnalysisInstance result = projectIngestionService.analyzeUploadedArchive(projectFolder);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/analyze-github")
    public ResponseEntity<ProjectAnalysisInstance> analyzeGitHubRepo(@RequestParam String repoUrl) throws IOException {
        logger.info("Received request to analyze GitHub repository");
        ProjectAnalysisInstance result = projectIngestionService.analyzeGitHubRepository(repoUrl);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/jobs/analyze")
    public ResponseEntity<Map<String, String>> startLocalAnalysisJob(@RequestParam String projectPath) {
        if (!localAnalysisEnabled) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Local filesystem analysis is disabled in this environment."
            );
        }
        requireJobService();
        String safeProjectPath = projectPath.replaceAll("[\\r\\n]", "_");
        logger.info("Starting async local analysis job: {}", safeProjectPath);
        String jobId = analysisJobService.startLocalJob(projectPath);
        return ResponseEntity.accepted().body(Map.of("jobId", jobId));
    }

    @PostMapping("/jobs/analyze-upload")
    public ResponseEntity<Map<String, String>> startUploadAnalysisJob(
            @RequestParam("project") MultipartFile projectFolder
    ) throws IOException {
        requireJobService();
        logger.info("Starting async upload analysis job");
        String jobId = analysisJobService.startUploadJob(projectFolder);
        return ResponseEntity.accepted().body(Map.of("jobId", jobId));
    }

    @PostMapping("/jobs/analyze-github")
    public ResponseEntity<Map<String, String>> startGitHubAnalysisJob(@RequestParam String repoUrl) {
        requireJobService();
        logger.info("Starting async GitHub analysis job");
        String jobId = analysisJobService.startGitHubJob(repoUrl);
        return ResponseEntity.accepted().body(Map.of("jobId", jobId));
    }

    @GetMapping("/jobs/{jobId}")
    public ResponseEntity<AnalysisJobStatusDTO> getAnalysisJobStatus(@PathVariable String jobId) {
        requireJobService();
        return analysisJobService.getJobStatus(jobId)
                .map(ResponseEntity::ok)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Analysis job not found"));
    }

    @DeleteMapping("/jobs/{jobId}")
    public ResponseEntity<Void> cancelAnalysisJob(@PathVariable String jobId) {
        requireJobService();
        boolean cancelled = analysisJobService.cancelJob(jobId);
        if (!cancelled) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Analysis job not found");
        }
        return ResponseEntity.noContent().build();
    }

    private void requireJobService() {
        if (analysisJobService == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Async analysis job service is unavailable");
        }
    }
}
