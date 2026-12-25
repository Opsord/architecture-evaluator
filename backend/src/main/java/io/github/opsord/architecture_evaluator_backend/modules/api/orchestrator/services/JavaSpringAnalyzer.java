package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.ClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.parts.LayerAnnotation;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.file_instance.FileInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.services.class_instance.ClassVisitor;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.services.file_instance.FileInstanceService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.ProcessedClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.FileAnalysisService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.ArchitecturalSignalsService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.DetectedProject;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.ProjectLanguage;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.gradle.GradleFileInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.pom.PomFileInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.services.GradleScannerService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.services.PomScannerService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.services.SrcScannerService;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class JavaSpringAnalyzer implements LanguageAnalyzer {

    private static final Logger logger = LoggerFactory.getLogger(JavaSpringAnalyzer.class);
    private static final String STAGE_ANALYZING = "ANALYZING";

    private final PomScannerService pomScannerService;
    private final GradleScannerService gradleScannerService;
    private final SrcScannerService srcScannerService;
    private final FileAnalysisService analysisService;
    private final FileInstanceService fileInstanceService;
    private final ArchitecturalSignalsService architecturalSignalsService;

    @Override
    public boolean supports(ProjectLanguage language) {
        return language == ProjectLanguage.JAVA;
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
        boolean isNoopListener = progressListener == null || progressListener == AnalysisProgressListener.NOOP;
        File projectRoot = detectedProject.projectRoot();
        listener.onProgress(STAGE_ANALYZING, 5, "Scanning Java source files...");
        List<File> srcFiles = srcScannerService.scanSrcFolder(new File(projectRoot, "src"));
        int totalFiles = srcFiles.size();
        int[] lastReportedPct = {-1};
        List<FileInstance> fileInstances = isNoopListener
                ? srcScannerService.parseJavaFiles(srcFiles, projectRoot)
                : srcScannerService.parseJavaFiles(
                        srcFiles,
                        projectRoot,
                        completed -> {
                            int parsePct = 10 + (int) Math.round((completed * 45.0) / Math.max(1, totalFiles));
                            if (parsePct != lastReportedPct[0] || completed == totalFiles) {
                                lastReportedPct[0] = parsePct;
                                listener.onProgress(
                                        STAGE_ANALYZING,
                                        parsePct,
                                        String.format("Parsing Java files (%d/%d)...", completed, totalFiles));
                            }
                        });
        if (fileInstances.isEmpty()) {
            logger.warn("No Java files found in the project at {}", projectRoot.getAbsolutePath());
            throw new IOException("No Java files found in the project");
        }

        List<FileInstance> fileInstancesWithoutTests = fileInstances.stream()
                .filter(fi -> fi.getClasses() != null && !fi.getClasses().isEmpty() && fi.getClasses().stream()
                        .noneMatch(cls -> cls.getLayerAnnotation() == LayerAnnotation.TESTING))
                .toList();

        Optional<PomFileInstance> pomFileInstance = pomScannerService.scanPomFile(projectRoot);
        Optional<GradleFileInstance> gradleFileInstance = gradleScannerService.scanGradleFile(projectRoot);

        listener.onProgress(STAGE_ANALYZING, 65, "Resolving class dependencies...");
        populateClassDependencies(fileInstancesWithoutTests);

        listener.onProgress(STAGE_ANALYZING, 80, "Analyzing architectural signals...");
        String internalBasePackage = determineInternalBasePackage(pomFileInstance, gradleFileInstance, fileInstances);
        List<ProcessedClassInstance> processedClasses = fileInstances.stream()
                .flatMap(compilationUnit -> analysisService.analyseFileInstance(
                        compilationUnit,
                        internalBasePackage,
                        pomFileInstance,
                        gradleFileInstance).stream())
                .toList();

        listener.onProgress(STAGE_ANALYZING, 92, "Refining hexagonal graph...");
        architecturalSignalsService.refineSignalsWithProjectGraph(processedClasses);

        ProjectAnalysisInstance instance = ProjectAnalysisOrganizer.organize(processedClasses);
        instance.setProjectName(projectRoot.getName());
        instance.setLanguage(ProjectLanguage.JAVA);
        instance.setRootPath(detectedProject.relativePath());
        pomFileInstance.ifPresent(instance::setPomFile);
        gradleFileInstance.ifPresent(instance::setGradleFile);
        return instance;
    }

    public void populateClassDependencies(List<FileInstance> allFiles) {
        if (allFiles == null || allFiles.isEmpty()) {
            return;
        }

        Set<String> projectFqns = new LinkedHashSet<>();
        Map<String, String> ownerTopLevelFqnByNestedFqn = new HashMap<>();
        indexProjectClassFqns(allFiles, projectFqns, ownerTopLevelFqnByNestedFqn);

        Map<String, Set<String>> dependentsByFqn = computeForwardDependencies(
                allFiles, projectFqns, ownerTopLevelFqnByNestedFqn
        );
        assignReverseDependents(allFiles, dependentsByFqn);
    }

    private void indexProjectClassFqns(
            List<FileInstance> allFiles,
            Set<String> projectFqns,
            Map<String, String> ownerTopLevelFqnByNestedFqn) {
        for (FileInstance file : allFiles) {
            for (ClassInstance cls : safeClasses(file)) {
                String clsFqn = resolveClassFqn(cls, file);
                if (clsFqn != null) {
                    projectFqns.add(clsFqn);
                    registerNestedClasses(cls.getInnerClasses(), clsFqn, ownerTopLevelFqnByNestedFqn);
                }
            }
        }
    }

    private Map<String, Set<String>> computeForwardDependencies(
            List<FileInstance> allFiles,
            Set<String> projectFqns,
            Map<String, String> ownerTopLevelFqnByNestedFqn) {
        Map<String, Set<String>> dependentsByFqn = new HashMap<>();
        for (FileInstance file : allFiles) {
            for (ClassInstance cls : safeClasses(file)) {
                String clsFqn = resolveClassFqn(cls, file);
                List<String> dependencies = fileInstanceService.getDependentClassFqns(
                        cls, file, projectFqns, ownerTopLevelFqnByNestedFqn);
                cls.setClassDependencies(dependencies);
                recordDependents(clsFqn, dependencies, dependentsByFqn);
            }
        }
        return dependentsByFqn;
    }

    private void recordDependents(
            String clsFqn,
            List<String> dependencies,
            Map<String, Set<String>> dependentsByFqn) {
        if (dependencies == null || clsFqn == null) {
            return;
        }
        for (String dependencyFqn : dependencies) {
            dependentsByFqn.computeIfAbsent(dependencyFqn, ignored -> new LinkedHashSet<>()).add(clsFqn);
        }
    }

    private void assignReverseDependents(List<FileInstance> allFiles, Map<String, Set<String>> dependentsByFqn) {
        for (FileInstance file : allFiles) {
            for (ClassInstance cls : safeClasses(file)) {
                String clsFqn = resolveClassFqn(cls, file);
                Set<String> dependents = clsFqn != null ? dependentsByFqn.get(clsFqn) : null;
                cls.setDependentClasses(dependents != null ? new ArrayList<>(dependents) : List.of());
            }
        }
    }

    private List<ClassInstance> safeClasses(FileInstance file) {
        return file.getClasses() != null ? file.getClasses() : List.of();
    }

    private String determineInternalBasePackage(
            Optional<PomFileInstance> pomFileInstance,
            Optional<GradleFileInstance> gradleFileInstance,
            List<FileInstance> projectCompUnits) {
        if (pomFileInstance.isPresent()) {
            String groupId = pomFileInstance.get().getGroupId();
            if (groupId != null && !groupId.isBlank()) {
                return groupId;
            }
        }
        if (gradleFileInstance.isPresent()) {
            String group = gradleFileInstance.get().getGroup();
            if (group != null && !group.isBlank()) {
                return group;
            }
        }
        return inferCommonBasePackage(projectCompUnits);
    }

    private String inferCommonBasePackage(List<FileInstance> projectCompUnits) {
        if (projectCompUnits == null || projectCompUnits.isEmpty()) {
            return null;
        }
        List<String[]> validPackages = projectCompUnits.stream()
                .map(FileInstance::getPackageName)
                .filter(pkg -> pkg != null && !pkg.isBlank() && !"default".equals(pkg))
                .distinct()
                .map(pkg -> pkg.split("\\."))
                .toList();
        if (validPackages.isEmpty()) {
            return null;
        }
        String[] first = validPackages.get(0);
        int commonLen = first.length;
        for (int i = 1; i < validPackages.size(); i++) {
            String[] current = validPackages.get(i);
            int max = Math.min(commonLen, current.length);
            int matched = 0;
            while (matched < max && first[matched].equals(current[matched])) {
                matched++;
            }
            commonLen = matched;
        }
        if (commonLen < 2) {
            return null;
        }
        return String.join(".", java.util.Arrays.copyOf(first, commonLen));
    }

    private String resolveClassFqn(ClassInstance cls, FileInstance file) {
        if (cls == null) {
            return null;
        }
        if (cls.getQualifiedName() != null && !cls.getQualifiedName().isBlank()) {
            return cls.getQualifiedName();
        }
        String pkg = file != null ? file.getPackageName() : cls.getPackageName();
        return ClassVisitor.buildQualifiedName(pkg, cls.getName());
    }

    private void registerNestedClasses(
            List<ClassInstance> nestedClasses,
            String ownerTopLevelFqn,
            Map<String, String> ownerTopLevelFqnByNestedFqn) {
        if (nestedClasses == null) {
            return;
        }
        for (ClassInstance nested : nestedClasses) {
            if (nested == null) {
                continue;
            }
            String nestedFqn = nested.getQualifiedName();
            if (nestedFqn != null && !nestedFqn.isBlank()) {
                ownerTopLevelFqnByNestedFqn.put(nestedFqn, ownerTopLevelFqn);
            }
            registerNestedClasses(nested.getInnerClasses(), ownerTopLevelFqn, ownerTopLevelFqnByNestedFqn);
        }
    }
}
