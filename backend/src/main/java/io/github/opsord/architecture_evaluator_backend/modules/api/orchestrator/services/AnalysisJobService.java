package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.AnalysisJobStatusDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.File;
import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class AnalysisJobService {

    private static final Logger logger = LoggerFactory.getLogger(AnalysisJobService.class);
    private static final long FINISHED_JOB_TTL_MS = 2 * 60 * 1000L;
    private static final long CLEANUP_INTERVAL_SECONDS = 60L;
    private static final int DEFAULT_MAX_ACTIVE_JOBS = 12;
    private static final String STATUS_QUEUED = "QUEUED";
    private static final String STATUS_RUNNING = "RUNNING";
    private static final String STATUS_COMPLETED = "COMPLETED";
    private static final String STATUS_FAILED = "FAILED";
    private static final String STATUS_CANCELLED = "CANCELLED";

    private final FileManagerService fileManagerService;
    private final ProjectIngestionService projectIngestionService;
    private final OrchestratorService orchestratorService;
    private final ExecutorService executor;
    private final ScheduledExecutorService cleanupExecutor;
    private final int maxActiveJobs;
    private final Map<String, JobEntry> jobs = new ConcurrentHashMap<>();

    @Autowired
    public AnalysisJobService(
            FileManagerService fileManagerService,
            ProjectIngestionService projectIngestionService,
            OrchestratorService orchestratorService
    ) {
        this(fileManagerService, projectIngestionService, orchestratorService, DEFAULT_MAX_ACTIVE_JOBS);
    }

    public AnalysisJobService(
            FileManagerService fileManagerService,
            ProjectIngestionService projectIngestionService,
            OrchestratorService orchestratorService,
            int maxActiveJobs
    ) {
        this.fileManagerService = fileManagerService;
        this.projectIngestionService = projectIngestionService;
        this.orchestratorService = orchestratorService;
        this.maxActiveJobs = Math.max(1, maxActiveJobs);
        int poolSize = Math.clamp(Runtime.getRuntime().availableProcessors(), 2, 4);
        AtomicInteger threadCounter = new AtomicInteger(1);
        this.executor = Executors.newFixedThreadPool(poolSize, runnable -> {
            Thread thread = new Thread(runnable, "archev-analysis-job-" + threadCounter.getAndIncrement());
            thread.setDaemon(true);
            return thread;
        });
        this.cleanupExecutor = Executors.newSingleThreadScheduledExecutor(runnable -> {
            Thread thread = new Thread(runnable, "archev-analysis-job-cleanup");
            thread.setDaemon(true);
            return thread;
        });
        this.cleanupExecutor.scheduleAtFixedRate(
                this::cleanupExpiredJobs,
                CLEANUP_INTERVAL_SECONDS,
                CLEANUP_INTERVAL_SECONDS,
                TimeUnit.SECONDS
        );
    }

    public String startUploadJob(MultipartFile projectArchive) throws IOException {
        cleanupExpiredJobs();
        ensureCapacity(null);
        // Persist the multipart upload synchronously before the HTTP request ends
        File savedArchive = fileManagerService.saveUploadedFile(projectArchive);
        File tempDir = savedArchive != null ? savedArchive.getParentFile() : null;
        Runnable cleanupTempDir = tempDir != null
                ? () -> fileManagerService.deleteRecursively(tempDir)
                : null;
        return submitJob(
                "EXTRACTING",
                15,
                "Archive received. Preparing extraction...",
                listener -> projectIngestionService.analyzeSavedArchive(savedArchive, listener),
                cleanupTempDir
        );
    }

    public String startGitHubJob(String repoUrl) {
        cleanupExpiredJobs();
        ensureCapacity(null);
        return submitJob(
                "DOWNLOADING",
                5,
                "Connecting to GitHub...",
                listener -> projectIngestionService.analyzeGitHubRepository(repoUrl, listener),
                null
        );
    }

    public String startLocalJob(String projectPath) {
        cleanupExpiredJobs();
        ensureCapacity(null);
        return submitJob(
                "SCANNING",
                10,
                "Scanning local project folder...",
                listener -> orchestratorService.orchestrateProjectAnalysis(projectPath, null, listener),
                null
        );
    }

    public Optional<AnalysisJobStatusDTO> getJobStatus(String jobId) {
        cleanupExpiredJobs();
        JobEntry entry = jobs.get(jobId);
        if (entry == null) {
            return Optional.empty();
        }
        return Optional.of(entry.toDto());
    }

    public boolean cancelJob(String jobId) {
        JobEntry entry = jobs.get(jobId);
        if (entry == null) {
            return false;
        }
        entry.cancel();
        return true;
    }

    private String submitJob(
            String initialStage,
            int initialProgress,
            String initialDetail,
            JobTask task,
            Runnable onEarlyCancelCleanup
    ) {
        ensureCapacity(onEarlyCancelCleanup);
        String jobId = UUID.randomUUID().toString();
        JobEntry entry = new JobEntry(jobId, initialStage, initialProgress, initialDetail, onEarlyCancelCleanup);
        jobs.put(jobId, entry);

        Future<?> future = executor.submit(() -> executeJob(jobId, entry, task));
        entry.setFuture(future);
        return jobId;
    }

    private void executeJob(String jobId, JobEntry entry, JobTask task) {
        if (!entry.markStarted()) {
            entry.runEarlyCancelCleanupOnce();
            return;
        }
        try {
            ProjectAnalysisInstance result = task.run(createJobListener(entry));
            finishJob(entry, result);
        } catch (AnalysisCancelledException e) {
            entry.markCancelled();
        } catch (Exception e) {
            handleJobFailure(jobId, entry, e);
        }
    }

    private AnalysisProgressListener createJobListener(JobEntry entry) {
        return (stage, progress, detail) -> {
            if (isJobAborted(entry)) {
                throw new AnalysisCancelledException();
            }
            entry.updateProgress(stage, progress, detail);
        };
    }

    private void finishJob(JobEntry entry, ProjectAnalysisInstance result) {
        if (isJobAborted(entry)) {
            entry.markCancelled();
        } else {
            entry.markCompleted(result);
        }
    }

    private void handleJobFailure(String jobId, JobEntry entry, Exception e) {
        if (isJobAborted(entry)) {
            entry.markCancelled();
            return;
        }
        logger.warn("Analysis job {} failed: {}", jobId, e.getMessage());
        String message = (e.getMessage() != null && !e.getMessage().isBlank())
                ? e.getMessage()
                : "An unexpected error occurred while analyzing the project.";
        entry.markFailed(message);
    }

    private boolean isJobAborted(JobEntry entry) {
        return entry.isCancelled() || Thread.currentThread().isInterrupted();
    }

    private void ensureCapacity(Runnable onRejectCleanup) {
        long activeCount = jobs.values().stream().filter(JobEntry::isActive).count();
        if (activeCount >= maxActiveJobs) {
            if (onRejectCleanup != null) {
                try {
                    onRejectCleanup.run();
                } catch (Exception ignored) {
                    // Best-effort temp cleanup
                }
            }
            throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Too many analysis jobs are currently running. Please wait a moment and try again."
            );
        }
    }

    private void cleanupExpiredJobs() {
        long now = Instant.now().toEpochMilli();
        jobs.entrySet().removeIf(e -> e.getValue().isExpired(now));
    }

    @PreDestroy
    public void shutdown() {
        cleanupExecutor.shutdownNow();
        executor.shutdownNow();
    }

    @FunctionalInterface
    private interface JobTask {
        ProjectAnalysisInstance run(AnalysisProgressListener listener) throws IOException;
    }

    private static final class JobEntry {
        private final String jobId;
        private final Runnable onEarlyCancelCleanup;
        private final AtomicBoolean cleanupRan = new AtomicBoolean(false);
        private boolean started = false;
        private boolean cancelled = false;
        private String status = STATUS_QUEUED;
        private String stage;
        private int progress;
        private String detail;
        private ProjectAnalysisInstance result;
        private String error;
        private long finishedAtMs = 0L;
        private Future<?> future;

        private JobEntry(
                String jobId,
                String stage,
                int progress,
                String detail,
                Runnable onEarlyCancelCleanup
        ) {
            this.jobId = jobId;
            this.stage = stage;
            this.progress = progress;
            this.detail = detail;
            this.onEarlyCancelCleanup = onEarlyCancelCleanup;
        }

        private synchronized void setFuture(Future<?> future) {
            this.future = future;
            if (this.cancelled && future != null) {
                future.cancel(true);
            }
        }

        private synchronized boolean isCancelled() {
            return cancelled;
        }

        private synchronized boolean markStarted() {
            if (cancelled) {
                return false;
            }
            this.started = true;
            this.status = STATUS_RUNNING;
            return true;
        }

        private synchronized void updateProgress(String stage, int progress, String detail) {
            if (cancelled) {
                return;
            }
            this.status = STATUS_RUNNING;
            if (stage != null) {
                this.stage = stage;
            }
            this.progress = Math.clamp(progress, 0, 99);
            if (detail != null) {
                this.detail = detail;
            }
        }

        private synchronized void markCompleted(ProjectAnalysisInstance result) {
            if (cancelled) {
                return;
            }
            this.status = STATUS_COMPLETED;
            this.stage = STATUS_COMPLETED;
            this.progress = 100;
            this.detail = "Analysis complete";
            this.result = result;
            this.finishedAtMs = Instant.now().toEpochMilli();
        }

        private synchronized void markFailed(String error) {
            if (cancelled) {
                return;
            }
            this.status = STATUS_FAILED;
            this.stage = STATUS_FAILED;
            this.error = error;
            this.finishedAtMs = Instant.now().toEpochMilli();
        }

        private synchronized void markCancelled() {
            this.cancelled = true;
            this.status = STATUS_CANCELLED;
            this.stage = STATUS_CANCELLED;
            this.detail = "Analysis cancelled";
            this.result = null;
            this.finishedAtMs = Instant.now().toEpochMilli();
        }

        private void cancel() {
            Future<?> futureToCancel;
            boolean shouldCleanupNow;
            synchronized (this) {
                this.cancelled = true;
                this.status = STATUS_CANCELLED;
                this.stage = STATUS_CANCELLED;
                this.detail = "Analysis cancelled";
                this.result = null;
                this.finishedAtMs = Instant.now().toEpochMilli();
                futureToCancel = this.future;
                shouldCleanupNow = !this.started;
            }
            if (futureToCancel != null) {
                futureToCancel.cancel(true);
            }
            if (shouldCleanupNow) {
                runEarlyCancelCleanupOnce();
            }
        }

        private void runEarlyCancelCleanupOnce() {
            if (onEarlyCancelCleanup != null && cleanupRan.compareAndSet(false, true)) {
                try {
                    onEarlyCancelCleanup.run();
                } catch (Exception ignored) {
                    // Best-effort temp cleanup
                }
            }
        }

        private synchronized boolean isActive() {
            return STATUS_QUEUED.equals(status) || STATUS_RUNNING.equals(status);
        }

        private synchronized boolean isExpired(long nowMs) {
            return finishedAtMs > 0L && (nowMs - finishedAtMs) > FINISHED_JOB_TTL_MS;
        }

        private synchronized AnalysisJobStatusDTO toDto() {
            return AnalysisJobStatusDTO.builder()
                    .jobId(jobId)
                    .status(status)
                    .stage(stage)
                    .progress(progress)
                    .detail(detail)
                    .result(result)
                    .error(error)
                    .build();
        }
    }
}
