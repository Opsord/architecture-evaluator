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
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.util.Map;

@RestController
@RequestMapping("/api/orchestrator")
public class OrchestratorController {

    private static final Logger logger = LoggerFactory.getLogger(OrchestratorController.class);
    private static final String JOB_ID_KEY = "jobId";
    private final OrchestratorService orchestratorService;
    private final ProjectIngestionService projectIngestionService;
    private final AnalysisJobService analysisJobService;
    private final boolean localAnalysisEnabled;
    private final Path allowedLocalBaseDir;

    @Autowired
    public OrchestratorController(
            OrchestratorService orchestratorService,
            ProjectIngestionService projectIngestionService,
            AnalysisJobService analysisJobService,
            @Value("${archev.local-analysis.enabled:false}") boolean localAnalysisEnabled,
            @Value("${archev.local-analysis.allowed-base-dir:}") String allowedLocalBaseDir
    ) {
        this.orchestratorService = orchestratorService;
        this.projectIngestionService = projectIngestionService;
        this.analysisJobService = analysisJobService;
        this.localAnalysisEnabled = localAnalysisEnabled;
        this.allowedLocalBaseDir = (allowedLocalBaseDir != null && !allowedLocalBaseDir.isBlank())
                ? Path.of(allowedLocalBaseDir).toAbsolutePath().normalize()
                : null;
    }

    public OrchestratorController(
            OrchestratorService orchestratorService,
            ProjectIngestionService projectIngestionService,
            AnalysisJobService analysisJobService,
            boolean localAnalysisEnabled
    ) {
        this(orchestratorService, projectIngestionService, analysisJobService, localAnalysisEnabled, "");
    }

    public OrchestratorController(
            OrchestratorService orchestratorService,
            ProjectIngestionService projectIngestionService,
            boolean localAnalysisEnabled
    ) {
        this(orchestratorService, projectIngestionService, null, localAnalysisEnabled, "");
    }

    @PostMapping("/analyze")
    public ResponseEntity<ProjectAnalysisInstance> analyzeProject(@RequestParam String projectPath) throws IOException {
        if (!localAnalysisEnabled) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Local filesystem analysis is disabled in this environment."
            );
        }
        String normalizedPath = validateAndNormalizeLocalPath(projectPath);
        logger.info("Received request to analyze project locally");
        ProjectAnalysisInstance result = orchestratorService.orchestrateProjectAnalysis(normalizedPath);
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
        String normalizedPath = validateAndNormalizeLocalPath(projectPath);
        logger.info("Starting async local analysis job");
        String jobId = analysisJobService.startLocalJob(normalizedPath);
        return ResponseEntity.accepted().body(Map.of(JOB_ID_KEY, jobId));
    }

    @PostMapping("/jobs/analyze-upload")
    public ResponseEntity<Map<String, String>> startUploadAnalysisJob(
            @RequestParam("project") MultipartFile projectFolder
    ) throws IOException {
        requireJobService();
        logger.info("Starting async upload analysis job");
        String jobId = analysisJobService.startUploadJob(projectFolder);
        return ResponseEntity.accepted().body(Map.of(JOB_ID_KEY, jobId));
    }

    @PostMapping("/jobs/analyze-github")
    public ResponseEntity<Map<String, String>> startGitHubAnalysisJob(@RequestParam String repoUrl) {
        requireJobService();
        logger.info("Starting async GitHub analysis job");
        String jobId = analysisJobService.startGitHubJob(repoUrl);
        return ResponseEntity.accepted().body(Map.of(JOB_ID_KEY, jobId));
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

    private String validateAndNormalizeLocalPath(String rawPath) {
        if (rawPath == null || rawPath.isBlank() || rawPath.indexOf('\0') >= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid project path.");
        }
        Path candidate;
        try {
            candidate = Path.of(rawPath);
        } catch (InvalidPathException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid project path.");
        }
        for (Path segment : candidate) {
            if ("..".equals(segment.toString())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Path traversal segments are not allowed.");
            }
        }
        Path normalized = candidate.toAbsolutePath().normalize();
        if (allowedLocalBaseDir != null && !normalized.startsWith(allowedLocalBaseDir)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Project path is outside the allowed base directory.");
        }
        return normalized.toString();
    }
}
