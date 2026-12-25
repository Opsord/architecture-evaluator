package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.file_instance.FileInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.ProcessedClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.FileAnalysisService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.ArchitecturalSignalsService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.DetectedProject;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.ProjectLanguage;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.node.PackageJsonFileInstance;
import lombok.Data;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.TimeUnit;

@Service
public class NodeTypeScriptAnalyzer implements LanguageAnalyzer {

    private static final Logger logger = LoggerFactory.getLogger(NodeTypeScriptAnalyzer.class);
    private static final String STAGE_ANALYZING = "ANALYZING";

    private final FileAnalysisService fileAnalysisService;
    private final ArchitecturalSignalsService architecturalSignalsService;
    private final ObjectMapper objectMapper;

    @Value("${archev.node-extractor.executable:}")
    private String extractorExecutable;

    @Value("${archev.node-extractor.node-binary:node}")
    private String nodeBinary;

    @Value("${archev.node-extractor.script-path:../analyzers/ts-extractor/dist/ts-extractor.cjs}")
    private String scriptPath;

    @Value("${archev.node-extractor.timeout-seconds:120}")
    private long timeoutSeconds;

    public NodeTypeScriptAnalyzer(
            FileAnalysisService fileAnalysisService,
            ArchitecturalSignalsService architecturalSignalsService,
            ObjectMapper objectMapper) {
        this.fileAnalysisService = fileAnalysisService;
        this.architecturalSignalsService = architecturalSignalsService;
        this.objectMapper = objectMapper;
    }

    @Override
    public boolean supports(ProjectLanguage language) {
        return language == ProjectLanguage.TYPESCRIPT || language == ProjectLanguage.JAVASCRIPT;
    }

    @Override
    public ProjectAnalysisInstance analyze(DetectedProject detectedProject) throws IOException {
        return analyze(detectedProject, AnalysisProgressListener.NOOP);
    }

    @Override
    public ProjectAnalysisInstance analyze(
            DetectedProject detectedProject,
            AnalysisProgressListener progressListener) throws IOException {
        AnalysisProgressListener listener = AnalysisProgressListener.orNoop(progressListener);
        File projectRoot = detectedProject.projectRoot();
        listener.onProgress(STAGE_ANALYZING, 15, "Extracting TypeScript/JavaScript AST...");
        TsExtractionResult extraction = invokeExtractor(projectRoot);
        if (extraction == null) {
            throw new IOException("Empty extraction result from Node/TS extractor");
        }

        List<FileInstance> files = extraction.getFiles() != null ? extraction.getFiles() : List.of();
        if (files.isEmpty()) {
            throw new IOException("No TypeScript/JavaScript source files found in the project");
        }

        listener.onProgress(STAGE_ANALYZING, 70, "Analyzing extracted modules...");
        Optional<PackageJsonFileInstance> packageJson = Optional.ofNullable(extraction.getPackageJson());
        List<ProcessedClassInstance> processedClasses = files.stream()
                .flatMap(fi -> fileAnalysisService.analyseNodeFileInstance(fi, packageJson).stream())
                .toList();

        listener.onProgress(STAGE_ANALYZING, 90, "Refining hexagonal graph...");
        architecturalSignalsService.refineSignalsWithProjectGraph(processedClasses);

        ProjectAnalysisInstance instance = ProjectAnalysisOrganizer.organize(processedClasses);
        String name = packageJson.map(PackageJsonFileInstance::getName)
                .filter(n -> !n.isBlank())
                .orElse(projectRoot.getName());
        instance.setProjectName(name);
        instance.setLanguage(extraction.getLanguage() != null ? extraction.getLanguage() : detectedProject.language());
        instance.setRootPath(detectedProject.relativePath());
        packageJson.ifPresent(instance::setPackageJsonFile);
        return instance;
    }

    private static final int MAX_STDERR_BYTES = 256 * 1024;

    private TsExtractionResult invokeExtractor(File projectRoot) throws IOException {
        List<String> command = buildCommand(projectRoot);
        if (logger.isInfoEnabled()) {
            logger.info("Running Node/TS extractor: {}", command.get(0));
        }

        ProcessBuilder pb = new ProcessBuilder(command);
        pb.redirectErrorStream(false);
        Process process;
        try {
            process = pb.start();
        } catch (IOException e) {
            throw new IOException("Failed to start Node/TS extractor process: " + e.getMessage(), e);
        }

        CompletableFuture<byte[]> stdoutFuture = CompletableFuture.supplyAsync(() -> {
            try (InputStream in = process.getInputStream()) {
                return in.readAllBytes();
            } catch (IOException e) {
                throw new CompletionException(e);
            }
        });
        CompletableFuture<byte[]> stderrFuture = CompletableFuture.supplyAsync(() -> {
            try (InputStream in = process.getErrorStream()) {
                return readBoundedBytes(in, MAX_STDERR_BYTES);
            } catch (IOException e) {
                return new byte[0];
            }
        });

        try {
            long effectiveTimeout = timeoutSeconds > 0 ? timeoutSeconds : 120;
            boolean finished = process.waitFor(effectiveTimeout, TimeUnit.SECONDS);
            if (!finished) {
                process.destroyForcibly();
                throw new IOException("Node/TS extractor timed out after " + effectiveTimeout + "s");
            }
            byte[] stdoutBytes = stdoutFuture.get(10, TimeUnit.SECONDS);
            byte[] stderrBytes = stderrFuture.get(5, TimeUnit.SECONDS);
            if (process.exitValue() != 0) {
                String err = new String(stderrBytes, StandardCharsets.UTF_8).trim();
                throw new IOException("Node/TS extractor failed (exit " + process.exitValue() + "): " + err);
            }
            return objectMapper.readValue(stdoutBytes, TsExtractionResult.class);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AnalysisCancelledException();
        } catch (IOException e) {
            throw e;
        } catch (Exception e) {
            Throwable cause = e.getCause() != null ? e.getCause() : e;
            throw new IOException("Failed reading Node/TS extractor output: " + cause.getMessage(), cause);
        } finally {
            if (process.isAlive()) {
                process.destroyForcibly();
            }
        }
    }

    private byte[] readBoundedBytes(InputStream in, int maxBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[4096];
        int total = 0;
        int read;
        while ((read = in.read(buffer)) != -1) {
            int toWrite = Math.min(read, maxBytes - total);
            if (toWrite > 0) {
                out.write(buffer, 0, toWrite);
                total += toWrite;
            }
        }
        return out.toByteArray();
    }

    private List<String> buildCommand(File projectRoot) throws IOException {
        List<String> cmd = new ArrayList<>();
        if (extractorExecutable != null && !extractorExecutable.isBlank()) {
            File exe = new File(extractorExecutable);
            if (exe.isFile()) {
                cmd.add(exe.getAbsolutePath());
                cmd.add(projectRoot.getAbsolutePath());
                return cmd;
            }
            logger.warn("Configured node-extractor executable not found at {}; falling back to node script", extractorExecutable);
        }

        File script = resolveScriptFile();
        if (script == null || !script.isFile()) {
            throw new IOException("Node/TS extractor script not found. Expected at: " + scriptPath);
        }
        cmd.add(nodeBinary != null && !nodeBinary.isBlank() ? nodeBinary : "node");
        cmd.add(script.getAbsolutePath());
        cmd.add(projectRoot.getAbsolutePath());
        return cmd;
    }

    private File resolveScriptFile() {
        if (scriptPath != null && !scriptPath.isBlank()) {
            File configured = new File(scriptPath);
            if (configured.isFile()) {
                return configured;
            }
        }
        // Fallback paths for running from repo root or backend/
        for (String candidate : List.of(
                "analyzers/ts-extractor/dist/ts-extractor.cjs",
                "../analyzers/ts-extractor/dist/ts-extractor.cjs")) {
            File f = new File(candidate);
            if (f.isFile()) {
                return f;
            }
        }
        return null;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class TsExtractionResult {
        private ProjectLanguage language;
        private PackageJsonFileInstance packageJson;
        private List<FileInstance> files;
    }
}
