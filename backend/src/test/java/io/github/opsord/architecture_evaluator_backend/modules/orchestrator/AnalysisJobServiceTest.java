package io.github.opsord.architecture_evaluator_backend.modules.orchestrator;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.AnalysisJobStatusDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.AnalysisJobService;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.AnalysisProgressListener;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.FileManagerService;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.OrchestratorService;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.ProjectIngestionService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.File;
import java.io.IOException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AnalysisJobServiceTest {

    @Mock
    private FileManagerService fileManagerService;

    @Mock
    private ProjectIngestionService projectIngestionService;

    @Mock
    private OrchestratorService orchestratorService;

    private AnalysisJobService jobService;

    @BeforeEach
    void setUp() {
        jobService = new AnalysisJobService(fileManagerService, projectIngestionService, orchestratorService);
    }

    @AfterEach
    void tearDown() {
        jobService.shutdown();
    }

    @Test
    void startLocalJob_shouldReportProgressAndComplete() throws Exception {
        ProjectAnalysisInstance expected = new ProjectAnalysisInstance();
        expected.setProjectName("demo-app");

        when(orchestratorService.orchestrateProjectAnalysis(eq("/repo"), eq(null), any(AnalysisProgressListener.class)))
                .thenAnswer(invocation -> {
                    AnalysisProgressListener listener = invocation.getArgument(2);
                    listener.onProgress("SCANNING", 45, "Scanning project structure...");
                    listener.onProgress("ANALYZING", 75, "Analyzing java codebase...");
                    return expected;
                });

        String jobId = jobService.startLocalJob("/repo");
        AnalysisJobStatusDTO finalStatus = awaitTerminalStatus(jobId);

        assertEquals("COMPLETED", finalStatus.getStatus());
        assertEquals(100, finalStatus.getProgress());
        assertSame(expected, finalStatus.getResult());
    }

    @Test
    void startGitHubJob_shouldMarkFailedOnException() throws Exception {
        when(projectIngestionService.analyzeGitHubRepository(eq("https://github.com/org/missing"), any()))
                .thenThrow(new IOException("Repository not found"));

        String jobId = jobService.startGitHubJob("https://github.com/org/missing");
        AnalysisJobStatusDTO finalStatus = awaitTerminalStatus(jobId);

        assertEquals("FAILED", finalStatus.getStatus());
        assertEquals("Repository not found", finalStatus.getError());
        assertNull(finalStatus.getResult());
    }

    @Test
    void cancelJob_shouldMarkCancelledAndPreventCompletionOverwrite() throws Exception {
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch allowProceed = new CountDownLatch(1);

        when(projectIngestionService.analyzeSavedArchive(any(File.class), any(AnalysisProgressListener.class)))
                .thenAnswer(invocation -> {
                    entered.countDown();
                    allowProceed.await(2, TimeUnit.SECONDS);
                    AnalysisProgressListener listener = invocation.getArgument(1);
                    listener.onProgress("ANALYZING", 70, "Still running");
                    return new ProjectAnalysisInstance();
                });

        File fakeTempDir = new File(System.getProperty("java.io.tmpdir"), "archev-test-dir");
        File fakeArchive = new File(fakeTempDir, "app.zip");
        MockMultipartFile multipart = new MockMultipartFile("project", "app.zip", "application/zip", new byte[]{1, 2});
        when(fileManagerService.saveUploadedFile(multipart)).thenReturn(fakeArchive);

        String jobId = jobService.startUploadJob(multipart);
        assertTrue(entered.await(2, TimeUnit.SECONDS));

        assertTrue(jobService.cancelJob(jobId));
        allowProceed.countDown();

        AnalysisJobStatusDTO status = jobService.getJobStatus(jobId).orElseThrow();
        assertEquals("CANCELLED", status.getStatus());
        assertNull(status.getResult());
    }

    @Test
    void startLocalJob_shouldRejectWhenMaxActiveJobsReached() throws Exception {
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        AnalysisJobService limitedService = new AnalysisJobService(
                fileManagerService, projectIngestionService, orchestratorService, 1);

        try {
            when(orchestratorService.orchestrateProjectAnalysis(eq("/repo-1"), eq(null), any(AnalysisProgressListener.class)))
                    .thenAnswer(invocation -> {
                        entered.countDown();
                        release.await(2, TimeUnit.SECONDS);
                        return new ProjectAnalysisInstance();
                    });

            limitedService.startLocalJob("/repo-1");
            assertTrue(entered.await(2, TimeUnit.SECONDS));

            ResponseStatusException ex = assertThrows(
                    ResponseStatusException.class,
                    () -> limitedService.startLocalJob("/repo-2")
            );
            assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatusCode());
        } finally {
            release.countDown();
            limitedService.shutdown();
        }
    }

    private AnalysisJobStatusDTO awaitTerminalStatus(String jobId) {
        long deadline = System.currentTimeMillis() + 3000;
        while (System.currentTimeMillis() < deadline) {
            AnalysisJobStatusDTO dto = jobService.getJobStatus(jobId).orElseThrow();
            if ("COMPLETED".equals(dto.getStatus())
                    || "FAILED".equals(dto.getStatus())
                    || "CANCELLED".equals(dto.getStatus())) {
                return dto;
            }
            java.util.concurrent.locks.LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(15));
        }
        fail("Job did not reach a terminal status in time");
        return null;
    }
}
